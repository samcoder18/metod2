from tests.test_profile import auth_headers


def test_put_schedule_replaces_all(client):
    h = auth_headers(client)
    items = [
        {"weekday": 0, "start_min": 600, "end_min": 1200},
        {"weekday": 2, "start_min": 600, "end_min": 1080},
    ]
    r = client.put("/me/schedule", json=items, headers=h)
    assert r.status_code == 200
    assert len(r.json()) == 2

    r = client.put("/me/schedule", json=[items[0]], headers=h)
    assert r.status_code == 200
    got = client.get("/me/schedule", headers=h).json()
    assert len(got) == 1
    assert got[0]["weekday"] == 0


def test_schedule_validation_422(client):
    h = auth_headers(client)
    assert client.put(
        "/me/schedule", json=[{"weekday": 7, "start_min": 0, "end_min": 60}], headers=h
    ).status_code == 422
    assert client.put(
        "/me/schedule", json=[{"weekday": 0, "start_min": 600, "end_min": 600}], headers=h
    ).status_code == 422


def test_time_off_create_and_delete(client):
    h = auth_headers(client)
    r = client.post("/me/time-off", json={"date": "2026-08-01", "reason": "отпуск"}, headers=h)
    assert r.status_code == 201
    tid = r.json()["id"]
    assert client.delete(f"/me/time-off/{tid}", headers=h).status_code == 204


def test_time_off_foreign_404(client):
    h1 = auth_headers(client)
    tid = client.post("/me/time-off", json={"date": "2026-08-01"}, headers=h1).json()["id"]
    h2 = auth_headers(client, email="other@example.com")
    assert client.delete(f"/me/time-off/{tid}", headers=h2).status_code == 404
