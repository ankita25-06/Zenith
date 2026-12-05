from collections import defaultdict
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session
from ..db import get_db
from ..models import User, Video, Subject, Question, Attempt, AttemptAnswer
from ..security import current_user
from ..skills.lessons import own_subject
from ..skills.scoring import weak_topics

router = APIRouter(prefix="/api/subjects", tags=["subjects"])

class SubjectIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)

@router.post("")
def create_subject(body: SubjectIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    name = " ".join(body.name.split())
    if not name:
        raise HTTPException(400, "Name can't be empty")
    mine = db.query(Subject).filter(Subject.user_id == user.id)
    if mine.count() >= 50:
        raise HTTPException(400, "You can have up to 50 subjects")
    if mine.filter(func.lower(Subject.name) == name.lower()).first():
        raise HTTPException(409, "You already have a subject with that name")
    s = Subject(user_id=user.id, name=name)
    db.add(s); db.commit(); db.refresh(s)
    return {"id": s.id, "name": s.name}

@router.get("")
def list_subjects(db: Session = Depends(get_db), user: User = Depends(current_user)):
    rows = (db.query(Subject, func.count(Video.id))
              .outerjoin(Video, Video.subject_id == Subject.id)
              .filter(Subject.user_id == user.id)
              .group_by(Subject.id).order_by(func.lower(Subject.name)).all())
    return [{"id": s.id, "name": s.name, "lesson_count": n} for s, n in rows]

@router.get("/{subject_id}")
def subject_detail(subject_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    s = own_subject(db, user, subject_id)
    lessons = (db.query(Video).filter_by(user_id=user.id, subject_id=s.id)
                 .order_by(Video.created_at.desc()).all())
    attempts = (db.query(Attempt).join(Video, Video.id == Attempt.video_id)
                  .filter(Attempt.user_id == user.id, Video.subject_id == s.id).all())
    pcts = [100 * max(a.marks, 0) / a.max_marks if a.max_marks else 100 * a.score / a.total
            for a in attempts if a.total]
    rows = (db.query(Question.topic, AttemptAnswer.is_correct)
              .join(AttemptAnswer, AttemptAnswer.question_id == Question.id)
              .join(Attempt, Attempt.id == AttemptAnswer.attempt_id)
              .join(Video, Video.id == Question.video_id)
              .filter(Attempt.user_id == user.id, Video.subject_id == s.id).all())
    stats = defaultdict(lambda: [0, 0])
    for topic, ok in rows:
        stats[topic][1] += 1
        stats[topic][0] += ok
    return {
        "id": s.id, "name": s.name,
        "tests_taken": len(attempts),
        "average_percent": round(sum(pcts) / len(pcts)) if pcts else None,
        "weak": weak_topics(dict(stats)),
        "lessons": [{"id": v.id, "title": v.title, "topics": v.topics, "source_type": v.source_type,
                     "subject": s.name, "created_at": v.created_at} for v in lessons],
    }

@router.delete("/{subject_id}")
def delete_subject(subject_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    s = own_subject(db, user, subject_id)
    db.query(Video).filter_by(user_id=user.id, subject_id=s.id).update({Video.subject_id: None})
    db.delete(s); db.commit()
    return {"ok": True}