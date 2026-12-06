from conftest import as_user

def test_subject_and_chapter_rules(client):
    r = client.post("/api/subjects", json={"name": "Physics"})
    assert r.status_code == 200
    sid = r.json()["id"]
    assert client.post("/api/subjects", json={"name": "  physics "}).status_code == 409

    assert client.post(f"/api/subjects/{sid}/chapters", json={"name": "Kinematics"}).status_code == 200
    assert client.post(f"/api/subjects/{sid}/chapters", json={"name": "kinematics"}).status_code == 409

    detail = client.get(f"/api/subjects/{sid}").json()
    assert [c["name"] for c in detail["chapters"]] == ["Kinematics"]

def test_users_cannot_see_each_others_data(client):
    sid = client.post("/api/subjects", json={"name": "Maths"}).json()["id"]
    as_user(2)
    assert client.get(f"/api/subjects/{sid}").status_code == 404
    assert client.get("/api/subjects").json() == []