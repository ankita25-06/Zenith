from collections import defaultdict
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session
from ..db import get_db
from ..models import User, Video, Question, Attempt, AttemptAnswer, Subject, QuestionReport
from ..skills.scoring import grade, time_stats, weak_topics
from ..security import current_user
from ..skills.youtube import get_transcript
from ..skills.lessons import make_lesson, own_subject, resolve_location
from sqlalchemy import func

router = APIRouter(prefix="/api", tags=["study"])

def own_video(db: Session, user: User, video_id: int) -> Video:
    v = db.query(Video).filter_by(id=video_id, user_id=user.id).first()
    if not v:
        raise HTTPException(404, "Video not found")   # 404, not 403: don't reveal it exists
    return v

class VideoIn(BaseModel):
    url: str
    subject_id: int | None = None
    chapter_id: int | None = None

@router.post("/videos")
def add_video(body: VideoIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    
    sid, cid = resolve_location(db, user, body.subject_id, body.chapter_id)
    try:
        yt_id, transcript = get_transcript(body.url)
    except ValueError as e:
        raise HTTPException(400, str(e))
    except Exception:
        raise HTTPException(422, "Couldn't get a transcript (video may have no captions)")
    try:
        video = make_lesson(db, user, transcript, "youtube", subject_id=sid,
                            url=body.url, youtube_id=yt_id,chapter_id=cid)
    except (ValueError, RuntimeError) as e:
        raise HTTPException(503, str(e))
    return {"id": video.id, "title": video.title}

@router.get("/videos")
def list_videos(db: Session = Depends(get_db), user: User = Depends(current_user)):
    rows = (db.query(Video, Subject.name)
              .outerjoin(Subject, Subject.id == Video.subject_id)
              .filter(Video.user_id == user.id)
              .order_by(Video.created_at.desc()).all())
    counts = dict(db.query(Question.video_id, func.count(Question.id))
                    .join(Video, Video.id == Question.video_id)
                    .filter(Video.user_id == user.id)
                    .group_by(Question.video_id).all())
    return [{"id": v.id, "title": v.title, "topics": v.topics, "source_type": v.source_type,
             "subject_id": v.subject_id, "subject": name, "chapter_id": v.chapter_id,"created_at": v.created_at,
             "config": v.config or {}, "question_count": counts.get(v.id, 0)}
            for v, name in rows]

@router.get("/videos/{video_id}")
def get_notes(video_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    v = own_video(db, user, video_id)
    return {"id": v.id, "title": v.title, "summary": v.summary, "key_points": v.key_points,
            "topics": v.topics, "url": v.url, "source_type": v.source_type,
            "subject_id": v.subject_id}

@router.get("/videos/{video_id}/test")
def start_test(video_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    v = own_video(db, user, video_id)
    qs = sorted(v.questions, key=lambda q: q.id)
    # answers and solutions are NOT sent to the browser
    return {"title": v.title, "config": v.config or {},
            "questions": [{"id": q.id, "subject": q.subject, "qtype": q.qtype, "topic": q.topic,
                           "question": q.question, "options": q.options} for q in qs]}

class SubmitIn(BaseModel):
    answers: dict[int, int] = {}      # question_id -> chosen option index (MCQ)
    numeric: dict[int, str] = {}      # question_id -> typed whole number (numerical)
    flagged: list[int] = []           # questions marked for review
    times: dict[int, float] = {}      # question_id -> seconds spent

def _secs(t) -> int:
    try:
        return min(max(int(t), 0), 7200)
    except (ValueError, OverflowError):
        return 0


@router.post("/videos/{video_id}/test/submit")
def submit_test(video_id: int, body: SubmitIn, db: Session = Depends(get_db),
                user: User = Depends(current_user)):
    v = own_video(db, user, video_id)
    marking = (v.config or {}).get("marking") or {"mcq": [1, 0], "numeric": [1, 0]}
    qs = sorted(v.questions, key=lambda q: q.id)
    ids = {q.id for q in qs}
    flagged = set(body.flagged) & ids
    times = {qid: _secs(t) for qid, t in body.times.items() if qid in ids}

    g = grade(qs, body.answers, body.numeric, marking)
    attempt = Attempt(user_id=user.id, video_id=v.id, score=g["correct"], total=len(qs),
                      marks=g["marks"], max_marks=g["max_marks"])
    db.add(attempt); db.flush()
    reported = {qid for (qid,) in db.query(QuestionReport.question_id)
                .filter(QuestionReport.user_id == user.id, QuestionReport.question_id.in_(list(ids)))}
    review = []
    for r in g["rows"]:
        q = r["q"]
        db.add(AttemptAnswer(attempt_id=attempt.id, question_id=q.id, chosen_index=r["idx"],
                             chosen_text=r["txt"], is_correct=r["is_correct"],
                             flagged=q.id in flagged, time_spent=times.get(q.id, 0)))
        is_mcq = q.qtype == "mcq"
        review.append({"question_id": q.id, "subject": q.subject, "topic": q.topic, "qtype": q.qtype,
                       "question": q.question, "options": q.options,
                       "attempted": r["attempted"], "is_correct": r["is_correct"],
                       "flagged": q.id in flagged, "time_spent": times.get(q.id, 0),
                       "reported": q.id in reported,
                       "your_answer": r["idx"] if is_mcq else r["txt"],
                       "correct_answer": q.answer_index if is_mcq else q.numeric_answer,
                       "solution": q.explanation})
    db.commit()
    return {"attempt_id": attempt.id, "marks": g["marks"], "max_marks": g["max_marks"],
            "score": g["correct"], "total": len(qs), "correct": g["correct"], "wrong": g["wrong"],
            "unattempted": g["skipped"],
            "percent": round(100 * max(g["marks"], 0) / g["max_marks"]) if g["max_marks"] else 0,
            "by_subject": g["by_subject"],
            "by_topic": {t: {"right": r, "total": n} for t, (r, n) in g["by_topic"].items()},
            "time": time_stats(g["rows"], times),
            "review": review}

@router.get("/attempts")
def attempts(db: Session = Depends(get_db), user: User = Depends(current_user)):
    rows = (db.query(Attempt, Video.title).join(Video, Video.id == Attempt.video_id)
              .filter(Attempt.user_id == user.id).order_by(Attempt.created_at).all())
    return [{"id": a.id, "video_id": a.video_id, "title": t, "score": a.score, "total": a.total,
             "marks": a.marks, "max_marks": a.max_marks, "created_at": a.created_at} for a, t in rows]


@router.get("/analytics/topics")
def topic_stats(db: Session = Depends(get_db), user: User = Depends(current_user)):
    rows = (db.query(Question.topic, AttemptAnswer.is_correct)
              .join(AttemptAnswer, AttemptAnswer.question_id == Question.id)
              .join(Attempt, Attempt.id == AttemptAnswer.attempt_id)
              .filter(Attempt.user_id == user.id).all())
    stats = defaultdict(lambda: [0, 0])
    for topic, ok in rows:
        stats[topic][1] += 1
        stats[topic][0] += ok
    return {"topics": {t: {"right": r, "total": n, "accuracy": round(r / n, 2)}
                       for t, (r, n) in stats.items()},
            "weak": weak_topics(dict(stats))}