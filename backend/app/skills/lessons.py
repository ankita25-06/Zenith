from fastapi import HTTPException
from sqlalchemy.orm import Session
from ..models import Question, Subject, User, Video
from .study_pack import build_study_pack
from datetime import datetime, timedelta, timezone
from ..config import settings

def own_subject(db: Session, user: User, subject_id: int) -> Subject:
    s = db.query(Subject).filter_by(id=subject_id, user_id=user.id).first()
    if not s:
        raise HTTPException(404, "Subject not found")
    return s

def make_lesson(db: Session, user: User, text: str, source_type: str, subject_id: int | None = None,
                url: str = "", youtube_id: str = "", source_name: str = "") -> Video:
    if len(text.strip()) < 50:
        raise ValueError("there isn't enough text to make notes from")
    since = datetime.now(timezone.utc) - timedelta(days=1)
    used = db.query(Video).filter(Video.user_id == user.id, Video.created_at >= since).count()
    if used >= settings.daily_lesson_limit:
        raise ValueError(f"you've reached today's limit of {settings.daily_lesson_limit} new notes. Try again tomorrow")
    pack = build_study_pack(text, source_type)
    video = Video(user_id=user.id, subject_id=subject_id, source_type=source_type,
                  source_name=source_name, youtube_id=youtube_id, url=url,
                  title=pack.title, summary=pack.summary,
                  key_points=pack.key_points, topics=pack.topics)
    video.questions = [Question(topic=q.topic, question=q.question, options=q.options,
                                answer_index=q.answer_index, explanation=q.explanation)
                       for q in pack.questions]
    db.add(video); db.commit(); db.refresh(video)
    return video