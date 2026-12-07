from conftest import as_user
from app.db import SessionLocal
from app.models import Question, Video

def seed(user_id):
    db = SessionLocal()
    v = Video(user_id=user_id, source_type="test", title="T", summary="s", key_points=[],
              topics=["t"], config={"marking": {"mcq": [4, -1], "numeric": [4, -1]}})
    v.questions = [Question(qtype="mcq", topic="t", question="What is two plus two exactly?",
                            options=["3", "4", "5", "6"], answer_index=1,
                            explanation="Two plus two equals four.")]
    db.add(v); db.commit()
    vid, qid = v.id, v.questions[0].id
    db.close()
    return vid, qid

def test_submit_stores_time_and_flags(client):
    vid, qid = seed(1)
    r = client.post(f"/api/videos/{vid}/test/submit",
                    json={"answers": {str(qid): 1}, "flagged": [qid], "times": {str(qid): 42}})
    body = r.json()
    assert body["marks"] == 4
    assert body["review"][0]["flagged"] is True and body["review"][0]["time_spent"] == 42
    assert body["time"]["total_seconds"] == 42

def test_only_the_owner_can_report_a_question(client):
    vid, qid = seed(1)
    assert client.post(f"/api/questions/{qid}/report", json={"reason": "wrong_answer"}).status_code == 200
    as_user(2)
    assert client.post(f"/api/questions/{qid}/report", json={"reason": "other"}).status_code == 404

def test_admin_routes_need_admin(client):
    assert client.get("/api/admin/reports").status_code == 403