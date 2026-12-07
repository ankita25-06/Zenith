from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import Question, QuestionReport, User, Video
from ..security import current_user, is_admin

router = APIRouter(prefix="/api/admin", tags=["admin"])

def admin_user(user: User = Depends(current_user)) -> User:
    if not is_admin(user):
        raise HTTPException(403, "Admins only")
    return user

@router.get("/reports")
def list_reports(status: Literal["open", "resolved", "dismissed"] = "open",
                 db: Session = Depends(get_db), admin: User = Depends(admin_user)):
    rows = (db.query(QuestionReport, Question, Video.title)
              .join(Question, Question.id == QuestionReport.question_id)
              .join(Video, Video.id == Question.video_id)
              .filter(QuestionReport.status == status)
              .order_by(QuestionReport.id.desc()).limit(100).all())
    return [{"id": r.id, "reason": r.reason, "note": r.note, "status": r.status,
             "created_at": r.created_at, "test": title, "question_id": q.id, "qtype": q.qtype,
             "subject": q.subject, "topic": q.topic, "question": q.question, "options": q.options,
             "answer_index": q.answer_index, "numeric_answer": q.numeric_answer,
             "solution": q.explanation} for r, q, title in rows]

class ResolveIn(BaseModel):
    status: Literal["resolved", "dismissed"]

@router.post("/reports/{report_id}/resolve")
def resolve(report_id: int, body: ResolveIn, db: Session = Depends(get_db),
            admin: User = Depends(admin_user)):
    r = db.get(QuestionReport, report_id)
    if not r:
        raise HTTPException(404, "Report not found")
    r.status = body.status
    db.commit()
    return {"ok": True}

class FixIn(BaseModel):
    answer_index: int | None = None
    numeric_answer: int | None = None
    solution: str | None = Field(None, max_length=6000)

@router.patch("/questions/{question_id}")
def fix_question(question_id: int, body: FixIn, db: Session = Depends(get_db),
                 admin: User = Depends(admin_user)):
    q = db.get(Question, question_id)
    if not q:
        raise HTTPException(404, "Question not found")
    if q.qtype == "mcq" and body.answer_index is not None:
        if not 0 <= body.answer_index < len(q.options):
            raise HTTPException(400, "That option doesn't exist")
        q.answer_index = body.answer_index
    if q.qtype == "numeric" and body.numeric_answer is not None:
        if abs(body.numeric_answer) > 10**9:
            raise HTTPException(400, "That number is too large")
        q.numeric_answer = body.numeric_answer
    if body.solution and body.solution.strip():
        q.explanation = body.solution.strip()
    db.commit()
    return {"ok": True}