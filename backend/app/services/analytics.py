from collections import defaultdict

from sqlalchemy import case, exists, func
from ..models import Attempt, AttemptAnswer, Chapter, Question, QuestionReport, Subject, Video
from sqlalchemy.orm import Session
from ..skills.scoring import weak_topics

class Bucket:
    """Running totals for one subject, one chapter, or everything."""
    def __init__(self):
        self.notes = 0
        self.tests = 0
        self.pcts: list[float] = []
        self.topics = defaultdict(lambda: [0, 0])    # topic -> [right, total]
        self.right = 0
        self.total = 0

    def summary(self) -> dict:
        n = len(self.pcts)
        return {
            "notes": self.notes,
            "tests": self.tests,
            "tests_taken": n,
            "average_percent": round(sum(self.pcts) / n) if n else None,
            "accuracy": round(100 * self.right / self.total) if self.total else None,
            "answered": self.total,
            "weak": weak_topics(dict(self.topics)),
        }

def _keys(subject_id, chapter_id):
    # ("all"), the subject, and either the chapter or the subject's "not in a chapter" pile
    return [("all", 0), ("s", subject_id), ("c", chapter_id) if chapter_id else ("u", subject_id)]

def build_buckets(db: Session, user_id: int, subject_id: int | None = None) -> dict:
    buckets: dict = defaultdict(Bucket)

    def scope(q):
        q = q.filter(Video.user_id == user_id)
        return q.filter(Video.subject_id == subject_id) if subject_id is not None else q

    # 1. how many notes / tests exist
    rows = (scope(db.query(Video.subject_id, Video.chapter_id, Video.source_type, func.count(Video.id)))
            .group_by(Video.subject_id, Video.chapter_id, Video.source_type).all())
    for sid, cid, kind, n in rows:
        for k in _keys(sid, cid):
            if kind in ("test", "exam"):
                buckets[k].tests += n
            else:
                buckets[k].notes += n

    # 2. each finished attempt as a percentage of the maximum marks
    rows = (scope(db.query(Attempt.marks, Attempt.max_marks, Attempt.score, Attempt.total,
                           Video.subject_id, Video.chapter_id)
                  .join(Video, Video.id == Attempt.video_id))
            .filter(Attempt.user_id == user_id).all())
    for marks, max_marks, score, total, sid, cid in rows:
        if max_marks:
            pct = 100 * max(marks, 0) / max_marks
        elif total:
            pct = 100 * score / total
        else:
            continue
        for k in _keys(sid, cid):
            buckets[k].pcts.append(pct)

    # 3. right/total per topic, counted in the database (questions the student reported are left out)
    reported = exists().where(QuestionReport.question_id == Question.id,
                              QuestionReport.user_id == user_id)
    right = func.sum(case((AttemptAnswer.is_correct.is_(True), 1), else_=0))
    rows = (scope(db.query(Video.subject_id, Video.chapter_id, Question.topic,
                           func.count(AttemptAnswer.id), right)
                  .select_from(AttemptAnswer)
                  .join(Attempt, Attempt.id == AttemptAnswer.attempt_id)
                  .join(Question, Question.id == AttemptAnswer.question_id)
                  .join(Video, Video.id == Question.video_id))
            .filter(Attempt.user_id == user_id, ~reported)
            .group_by(Video.subject_id, Video.chapter_id, Question.topic).all())

def overview(db: Session, user_id: int) -> dict:
    b = build_buckets(db, user_id)
    subjects = db.query(Subject).filter_by(user_id=user_id).order_by(func.lower(Subject.name)).all()
    chapters = (db.query(Chapter).filter_by(user_id=user_id)
                  .order_by(Chapter.position, Chapter.id).all())
    out, focus = [], []
    for s in subjects:
        chs = []
        for c in (c for c in chapters if c.subject_id == s.id):
            summ = b[("c", c.id)].summary()
            chs.append({"id": c.id, "name": c.name, **summ})
            if summ["answered"] >= 5 and summ["accuracy"] is not None:
                focus.append({"subject": s.name, "subject_id": s.id, "chapter": c.name,
                              "chapter_id": c.id, "accuracy": summ["accuracy"]})
        subj = b[("s", s.id)].summary()
        if not chs and subj["answered"] >= 5:
            focus.append({"subject": s.name, "subject_id": s.id, "chapter": None,
                          "chapter_id": None, "accuracy": subj["accuracy"]})
        out.append({"id": s.id, "name": s.name, **subj, "chapters": chs,
                    "unsorted": b[("u", s.id)].summary()})
    focus.sort(key=lambda f: f["accuracy"])
    return {"overall": b[("all", 0)].summary(), "subjects": out,
            "unassigned": b[("s", None)].summary(), "focus": focus[:5]}

def practice_topics(db: Session, user_id: int, subject_id: int,
                    chapter_id: int | None = None, limit: int = 6) -> list[str]:
    b = build_buckets(db, user_id, subject_id)
    bucket = b[("c", chapter_id)] if chapter_id else b[("s", subject_id)]
    ranked = sorted((r / t, -t, name) for name, (r, t) in bucket.topics.items()
                    if t >= 2 and r / t < 0.8)
    return [name for _, _, name in ranked[:limit]]