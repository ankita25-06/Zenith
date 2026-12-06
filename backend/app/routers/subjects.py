from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import Chapter, Subject, User, Video
from ..security import current_user
from ..services.analytics import build_buckets
from ..skills.lessons import own_subject

router = APIRouter(prefix="/api/subjects", tags=["subjects"])
MAX_SUBJECTS = 50

class NameIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)

def clean_name(raw: str) -> str:
    name = " ".join(raw.split())
    if not name:
        raise HTTPException(400, "Name can't be empty")
    return name

@router.post("")
def create_subject(body: NameIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    name = clean_name(body.name)
    if db.query(func.count(Subject.id)).filter(Subject.user_id == user.id).scalar() >= MAX_SUBJECTS:
        raise HTTPException(400, f"You can have up to {MAX_SUBJECTS} subjects")
    s = Subject(user_id=user.id, name=name, name_key=name.casefold())
    db.add(s)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "You already have a subject with that name")
    db.refresh(s)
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
    b = build_buckets(db, user.id, s.id)
    chapters = (db.query(Chapter).filter_by(subject_id=s.id, user_id=user.id)
                  .order_by(Chapter.position, Chapter.id).all())
    lessons = (db.query(Video).filter_by(user_id=user.id, subject_id=s.id)
                 .order_by(Video.created_at.desc()).all())
    return {
        "id": s.id, "name": s.name, **b[("s", s.id)].summary(),
        "chapters": [{"id": c.id, "name": c.name, **b[("c", c.id)].summary()} for c in chapters],
        "lessons": [{"id": v.id, "title": v.title, "topics": v.topics, "source_type": v.source_type,
                     "subject": s.name, "chapter_id": v.chapter_id, "created_at": v.created_at}
                    for v in lessons],
    }

@router.delete("/{subject_id}")
def delete_subject(subject_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    s = own_subject(db, user, subject_id)
    # the notes stay (under "All notes"); only the subject and its chapters go
    db.query(Video).filter_by(user_id=user.id, subject_id=s.id).update(
        {Video.subject_id: None, Video.chapter_id: None})
    db.query(Chapter).filter_by(subject_id=s.id, user_id=user.id).delete()
    db.delete(s)
    db.commit()
    return {"ok": True}