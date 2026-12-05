from collections import defaultdict
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session
from ..db import get_db
from ..models import User, Video, Question, Attempt, AttemptAnswer, Subject
from ..security import current_user
from ..skills.youtube import get_transcript
from ..skills.scoring import score_attempt, weak_topics
from ..skills.lessons import make_lesson, own_subject

router = APIRouter(prefix="/api", tags=["study"])

def own_video(db: Session, user: User, video_id: int) -> Video:
    v = db.query(Video).filter_by(id=video_id, user_id=user.id).first()
    if not v:
        raise HTTPException(404, "Video not found")   # 404, not 403: don't reveal it exists
    return v

class VideoIn(BaseModel):
    url: str
    subject_id: int | None = None

@router.post("/videos")
def add_video(body: VideoIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    sid = own_subject(db, user, body.subject_id).id if body.subject_id else None
    try:
        yt_id, transcript = get_transcript(body.url)
    except ValueError as e:
        raise HTTPException(400, str(e))
    except Exception:
        raise HTTPException(422, "Couldn't get a transcript (video may have no captions)")
    try:
        video = make_lesson(db, user, transcript, "youtube", subject_id=sid,
                            url=body.url, youtube_id=yt_id)
    except (ValueError, RuntimeError) as e:
        raise HTTPException(503, str(e))
    return {"id": video.id, "title": video.title}

@router.get("/videos")
def list_videos(db: Session = Depends(get_db), user: User = Depends(current_user)):
    rows = (db.query(Video, Subject.name)
              .outerjoin(Subject, Subject.id == Video.subject_id)
              .filter(Video.user_id == user.id)
              .order_by(Video.created_at.desc()).all())
    return [{"id": v.id, "title": v.title, "topics": v.topics, "source_type": v.source_type,
             "subject_id": v.subject_id, "subject": name, "created_at": v.created_at}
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
    # answers are NOT sent to the browser
    return [{"id": q.id, "topic": q.topic, "question": q.question, "options": q.options}
            for q in v.questions]

class SubmitIn(BaseModel):
    answers: dict[int, int]   # question_id -> chosen option index

@router.post("/videos/{video_id}/test/submit")
def submit_test(video_id: int, body: SubmitIn, db: Session = Depends(get_db),
                user: User = Depends(current_user)):
    v = own_video(db, user, video_id)
    correct, total, per_topic = score_attempt(v.questions, body.answers)
    attempt = Attempt(user_id=user.id, video_id=v.id, score=correct, total=total)
    db.add(attempt); db.flush()
    review = []
    for q in v.questions:
        chosen = body.answers.get(q.id)
        ok = chosen == q.answer_index
        db.add(AttemptAnswer(attempt_id=attempt.id, question_id=q.id,
                             chosen_index=chosen, is_correct=ok))
        review.append({"question_id": q.id, "question": q.question, "your_answer": chosen,
                       "correct_answer": q.answer_index, "is_correct": ok,
                       "explanation": q.explanation, "topic": q.topic})
    db.commit()
    return {"attempt_id": attempt.id, "score": correct, "total": total,
            "percent": round(100 * correct / total) if total else 0,
            "by_topic": {t: {"right": r, "total": n} for t, (r, n) in per_topic.items()},
            "review": review}

@router.get("/attempts")
def attempts(db: Session = Depends(get_db), user: User = Depends(current_user)):
    rows = (db.query(Attempt, Video.title)
              .join(Video, Video.id == Attempt.video_id)
              .filter(Attempt.user_id == user.id)
              .order_by(Attempt.created_at).all())
    return [{"id": a.id, "video_id": a.video_id, "title": t, "score": a.score,
             "total": a.total, "created_at": a.created_at} for a, t in rows]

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