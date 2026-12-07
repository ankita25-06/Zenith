from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import Question, QuestionReport, User, Video
from ..ratelimit import rate_limit
from ..security import current_user

router = APIRouter(prefix="/api", tags=["reports"])

class ReportIn(BaseModel):
    reason: Literal["wrong_answer", "wrong_solution", "unclear", "other"]
    note: str = Field("", max_length=1000)

@router.post("/questions/{question_id}/report",
             dependencies=[Depends(rate_limit("report", 30, 600))])
def report_question(question_id: int, body: ReportIn, db: Session = Depends(get_db),
                    user: User = Depends(current_user)):
    q = (db.query(Question).join(Video, Video.id == Question.video_id)
           .filter(Question.id == question_id, Video.user_id == user.id).first())
    if not q:
        raise HTTPException(404, "Question not found")
    r = db.query(QuestionReport).filter_by(user_id=user.id, question_id=q.id).first()
    if r:
        r.reason, r.note, r.status = body.reason, body.note.strip(), "open"
    else:
        db.add(QuestionReport(user_id=user.id, question_id=q.id, reason=body.reason,
                              note=body.note.strip()))
    try:
        db.commit()
    except IntegrityError:          # a double click created it first, which is fine
        db.rollback()
    return {"ok": True}