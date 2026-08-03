from datetime import date, timedelta

from tests.test_profile import auth_headers


def future_weekday(weekday: int = 0) -> date:
    """Ближайший будущий день с заданным weekday (0=пн), минимум завтра."""
    d = date.today() + timedelta(days=1)
    while d.weekday() != weekday:
        d += timedelta(days=1)
    return d


def setup_master(client, slug="anna"):
    h = auth_headers(client, email=f"{slug}@example.com")
    client.patch("/me/profile", json={"slug": slug, "practice_name": f"Студия {slug}"}, headers=h)
    return h


def add_service(client, h, name="Массаж", duration=60, price=3000):
    return client.post(
        "/me/services",
        json={"name": name, "duration_min": duration, "price_rub": price},
        headers=h,
    ).json()["id"]


def test_public_master_404(client):
    assert client.get("/public/nope").status_code == 404


def test_public_master_returns_services(client):
    h = setup_master(client)
    sid = add_service(client, h)
    r = client.get("/public/anna")
    assert r.status_code == 200
    body = r.json()
    assert body["practice_name"] == "Студия anna"
    assert [s["id"] for s in body["services"]] == [sid]


def test_slots_empty_without_schedule(client):
    h = setup_master(client)
    sid = add_service(client, h)
    r = client.get(f"/public/anna/slots?date={future_weekday(0).isoformat()}&service_id={sid}")
    assert r.status_code == 200
    assert r.json()["slots"] == []


def test_slots_with_schedule(client):
    h = setup_master(client)
    sid = add_service(client, h)
    client.put("/me/schedule", json=[{"weekday": 0, "start_min": 600, "end_min": 720}], headers=h)
    r = client.get(f"/public/anna/slots?date={future_weekday(0).isoformat()}&service_id={sid}")
    assert r.json()["slots"] == ["10:00", "10:30", "11:00"]


def test_slots_foreign_service_404(client):
    h1 = setup_master(client)
    sid = add_service(client, h1)
    setup_master(client, slug="boris")
    r = client.get(f"/public/boris/slots?date={future_weekday(0).isoformat()}&service_id={sid}")
    assert r.status_code == 404


def test_slots_time_off_day(client):
    h = setup_master(client)
    sid = add_service(client, h)
    client.put("/me/schedule", json=[{"weekday": 0, "start_min": 600, "end_min": 720}], headers=h)
    day = future_weekday(0).isoformat()
    client.post("/me/time-off", json={"date": day, "reason": "отпуск"}, headers=h)
    r = client.get(f"/public/anna/slots?date={day}&service_id={sid}")
    assert r.json()["slots"] == []


def test_public_master_has_profile_and_service_description(client, db):
    h = setup_master(client)
    sid = add_service(client, h, name="Массаж", duration=60, price=3000)
    client.patch(f"/me/services/{sid}", json={"description": "Расслабляющий"}, headers=h)
    client.patch("/me/profile", json={"bio": "О себе", "city": "Москва",
                                      "experience_years": 7}, headers=h)
    r = client.get("/public/anna")
    data = r.json()
    assert data["bio"] == "О себе"
    assert data["city"] == "Москва"
    assert data["experience_years"] == 7
    assert data["services"][0]["description"] == "Расслабляющий"
    assert data["rating_avg"] is None
    assert data["reviews_count"] == 0
