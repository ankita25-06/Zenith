from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from pydantic import BaseModel

from ..db import get_db
from ..models import Chapter, User, Video
from ..security import current_user
from ..skills.lessons import own_chapter, own_subject, resolve_location
from .subjects import NameIn, clean_name

router = APIRouter(prefix="/api", tags=["chapters"])
MAX_CHAPTERS = 100

def chapter_out(c: Chapter, lessons: int = 0) -> dict:
    return {"id": c.id, "name": c.name, "subject_id": c.subject_id, "lesson_count": lessons}

@router.get("/subjects/{subject_id}/chapters")
def list_chapters(subject_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    own_subject(db, user, subject_id)
    rows = (db.query(Chapter, func.count(Video.id))
              .outerjoin(Video, Video.chapter_id == Chapter.id)
              .filter(Chapter.subject_id == subject_id, Chapter.user_id == user.id)
              .group_by(Chapter.id).order_by(Chapter.position, Chapter.id).all())
    return [chapter_out(c, n) for c, n in rows]

@router.post("/subjects/{subject_id}/chapters")
def create_chapter(subject_id: int, body: NameIn, db: Session = Depends(get_db),
                   user: User = Depends(current_user)):
    own_subject(db, user, subject_id)
    name = clean_name(body.name)
    count, top = (db.query(func.count(Chapter.id), func.coalesce(func.max(Chapter.position), 0))
                    .filter(Chapter.subject_id == subject_id).one())
    if count >= MAX_CHAPTERS:
        raise HTTPException(400, f"A subject can have up to {MAX_CHAPTERS} chapters")
    c = Chapter(user_id=user.id, subject_id=subject_id, name=name,
                name_key=name.casefold(), position=top + 1)
    db.add(c)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "This subject already has a chapter with that name")
    db.refresh(c)
    return chapter_out(c)

@router.patch("/chapters/{chapter_id}")
def rename_chapter(chapter_id: int, body: NameIn, db: Session = Depends(get_db),
                   user: User = Depends(current_user)):
    c = own_chapter(db, user, chapter_id)
    name = clean_name(body.name)
    c.name, c.name_key = name, name.casefold()
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "This subject already has a chapter with that name")
    return chapter_out(c)

@router.delete("/chapters/{chapter_id}")
def delete_chapter(chapter_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    c = own_chapter(db, user, chapter_id)
    db.query(Video).filter_by(user_id=user.id, chapter_id=c.id).update({Video.chapter_id: None})
    db.delete(c)
    db.commit()
    return {"ok": True}

class LocationIn(BaseModel):
    subject_id: int | None = None
    chapter_id: int | None = None

@router.patch("/videos/{video_id}/location")
def move_lesson(video_id: int, body: LocationIn, db: Session = Depends(get_db),
                user: User = Depends(current_user)):
    v = db.query(Video).filter_by(id=video_id, user_id=user.id).first()
    if not v:
        raise HTTPException(404, "Not found")
    v.subject_id, v.chapter_id = resolve_location(db, user, body.subject_id, body.chapter_id)
    db.commit()
    return {"ok": True}