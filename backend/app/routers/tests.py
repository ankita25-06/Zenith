from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session
from ..config import settings
from ..db import get_db
from ..models import TestJob, User
from ..security import current_user
from ..skills.exams import EXAMS, exam_totals
from ..skills.lessons import own_subject
from ..skills.test_gen import plan_test, run_job
from ..ratelimit import rate_limit
from ..skills.lessons import own_subject, resolve_location
from ..services.analytics import practice_topics
KINDS = {"topics", "material", "notes", "exam", "weak"}

router = APIRouter(prefix="/api/tests", tags=["tests"])
KINDS = {"topics", "material", "notes", "exam"}
DIFFICULTY = {"easy", "medium", "hard", "mixed"}
MAX_FILES, MAX_FILE, MAX_TOTAL = 10, 10 * 1024 * 1024, 25 * 1024 * 1024



def refresh_stale(db: Session, job: TestJob):
    if job.status in ("queued", "running"):
        ts = job.updated_at.replace(tzinfo=None) if job.updated_at.tzinfo else job.updated_at
        if datetime.now(timezone.utc).replace(tzinfo=None) - ts > timedelta(minutes=10):
            job.status = "failed"
            job.error = "This took too long or the server restarted. Please try again."
            db.commit()

def job_out(j: TestJob) -> dict:
    return {"id": j.id, "title": j.title, "status": j.status, "done": j.done, "total": j.total,
            "error": j.error, "note": j.note, "video_id": j.video_id}

@router.get("/presets")
def presets(user: User = Depends(current_user)):
    return {"daily_limit": settings.daily_test_limit,
            "exams": {k: {"label": ex["label"], "marking": ex["marking"], "note": ex["note"],
                          "full": exam_totals(k, "full"), "short": exam_totals(k, "short")}
                      for k, ex in EXAMS.items()}}

@router.get("/jobs")
def jobs(db: Session = Depends(get_db), user: User = Depends(current_user)):
    rows = db.query(TestJob).filter_by(user_id=user.id).order_by(TestJob.id.desc()).limit(5).all()
    for j in rows:
        refresh_stale(db, j)
    return [job_out(j) for j in rows]

@router.post("/generate")
def generate(
    background: BackgroundTasks,
    kind: str = Form(...),
    text: str = Form(""),
    exam: str = Form(""),
    size: str = Form("full"),
    count: int = Form(15),
    minutes: int = Form(0),
    difficulty: str = Form("mixed"),
    subject_id: int | None = Form(None),
    notes_subject_id: int | None = Form(None),
    files: list[UploadFile] = File(default=[]),
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    if kind not in KINDS:
        raise HTTPException(400, "Unknown test type")
    if not settings.llm_api_key and not settings.llm_base_url:
        raise HTTPException(503, "No LLM key is set on the server.")
    text = text.strip()[:6000]
    if kind == "exam":
        if exam not in EXAMS or size not in ("full", "short"):
            raise HTTPException(400, "Unknown exam")
    else:
        if difficulty not in DIFFICULTY:
            difficulty = "mixed"
        count = min(max(count, 5), 50)
        minutes = min(max(minutes, 0), 300)
    if kind == "topics" and len(text) < 3:
        raise HTTPException(400, "Tell me which topics the test should cover.")

    blobs, total_bytes = [], 0
    if kind == "material":
        for f in files:
            if not f.filename or len(blobs) >= MAX_FILES:
                continue
            data = f.file.read(MAX_FILE + 1)
            if len(data) > MAX_FILE:
                raise HTTPException(413, f"{f.filename[:60]} is bigger than 10 MB")
            total_bytes += len(data)
            if total_bytes > MAX_TOTAL:
                raise HTTPException(413, "The files are too large in total (25 MB limit)")
            blobs.append((f.filename[:120], (f.content_type or "").lower(), data))
        if not text and not blobs:
            raise HTTPException(400, "Paste some text or add files.")

    items = None
    if kind == "weak":
        if not sid:
            raise HTTPException(400, "Choose a subject first.")
        items = practice_topics(db, user.id, sid, cid)
        if not items:
            raise HTTPException(400, "No weak topics yet. Take a few tests in this subject first.")

    sid, cid = resolve_location(db, user, subject_id, chapter_id)
    nsid = own_subject(db, user, notes_subject_id).id if (kind == "notes" and notes_subject_id) else None

    active = db.query(TestJob).filter(TestJob.user_id == user.id,
                                      TestJob.status.in_(["queued", "running"])).all()
    for j in active:
        refresh_stale(db, j)
    if any(j.status in ("queued", "running") for j in active):
        raise HTTPException(409, "A test is already being made. Wait for it to finish.")
    since = datetime.now(timezone.utc) - timedelta(days=1)
    made = db.query(TestJob).filter(TestJob.user_id == user.id, TestJob.created_at >= since,
                                    TestJob.status != "failed").count()
    if made >= settings.daily_test_limit:
        raise HTTPException(429, f"You've reached today's limit of {settings.daily_test_limit} generated tests.")

    spec = {"kind": kind, "text": text, "exam": exam, "size": size, "count": count,
            "minutes": minutes, "difficulty": difficulty, "save_to": sid,"chapter_id": cid,
            "notes_subject_id": nsid, "items": items,"files": blobs}
    plan = plan_test(spec)
    job = TestJob(user_id=user.id, title=plan["title"], total=plan["total"], status="queued")
    db.add(job); db.commit(); db.refresh(job)
    background.add_task(run_job, job.id, spec, plan)
    return {"job_id": job.id, "total": plan["total"], "minutes": plan["minutes"]}