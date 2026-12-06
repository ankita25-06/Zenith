from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ..config import settings
from ..models import Chapter, Question, Subject, User, Video
from .study_pack import build_study_pack

def own_subject(db: Session, user: User, subject_id: int) -> Subject:
    s = db.query(Subject).filter_by(id=subject_id, user_id=user.id).first()
    if not s:
        raise HTTPException(404, "Subject not found")
    return s

def own_chapter(db: Session, user: User, chapter_id: int) -> Chapter:
    c = db.query(Chapter).filter_by(id=chapter_id, user_id=user.id).first()
    if not c:
        raise HTTPException(404, "Chapter not found")
    return c

def resolve_location(db: Session, user: User, subject_id: int | None,
                     chapter_id: int | None) -> tuple[int | None, int | None]:
    """Check ownership and return a consistent (subject_id, chapter_id)."""
    if chapter_id:
        ch = own_chapter(db, user, chapter_id)
        if subject_id and subject_id != ch.subject_id:
            raise HTTPException(400, "That chapter belongs to a different subject")
        return ch.subject_id, ch.id
    if subject_id:
        return own_subject(db, user, subject_id).id, None
    return None, None

def make_lesson(db: Session, user: User, text: str, source_type: str,
                subject_id: int | None = None, chapter_id: int | None = None,
                url: str = "", youtube_id: str = "", source_name: str = "") -> Video:
    if len(text.strip()) < 50:
        raise ValueError("there isn't enough text to make notes from")
    since = datetime.now(timezone.utc) - timedelta(days=1)
    used = db.query(Video).filter(Video.user_id == user.id, Video.created_at >= since,
                                  Video.source_type.notin_(["test", "exam"])).count()
    if used >= settings.daily_lesson_limit:
        raise ValueError(f"you've reached today's limit of {settings.daily_lesson_limit} new notes. Try again tomorrow")
    pack = build_study_pack(text, source_type)
    video = Video(user_id=user.id, subject_id=subject_id, chapter_id=chapter_id,
                  source_type=source_type, source_name=source_name, youtube_id=youtube_id, url=url,
                  title=pack.title, summary=pack.summary,
                  key_points=pack.key_points, topics=pack.topics)
    video.questions = [Question(topic=q.topic, question=q.question, options=q.options,
                                answer_index=q.answer_index, explanation=q.explanation)
                       for q in pack.questions]
    db.add(video); db.commit(); db.refresh(video)
    return video