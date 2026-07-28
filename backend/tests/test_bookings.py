from sqlalchemy import select

from app.core import notifications
from app.models import Booking, Reminder
from tests.test_profile import auth_headers
from tests.test_public import add_service, setup_master


def setup_bookable(client):
    h = setup_master(client)
    sid = add_service(client, h)
    client.put("/me/schedule", json=[{"weekday": 0, "start_min": 600, "end_min": 1200}], headers=h)
    return h, sid


def create_by_master(client, h, sid, time_str="10:00", **extra):
    payload = {
        "service_id": sid, "date": "2026-08-03", "time": time_str,
        "name": "Анна", "phone": "+79001111111",
    }
    payload.update(extra)
    return client.post("/me/bookings", json=payload, headers=h)


def test_list_bookings_empty(client):
    h = auth_headers(client)
    assert client.get("/me/bookings", headers=h).json() == []


def test_master_create_confirmed_with_reminders(client, db, monkeypatch):
    h, sid = setup_bookable(client)
    calls = []
    monkeypatch.setattr(notifications, "notify_client_confirmed",
                        lambda *args: calls.append(args))
    r = create_by_master(client, h, sid)
    assert r.status_code == 201
    body = r.json()
    assert body["status"] == "confirmed"
    assert body["source"] == "master"
    assert body["client"]["name"] == "Анна"
    assert body["service"]["name"] == "Массаж"
    reminders = db.scalars(select(Reminder)).all()
    assert {r.kind for r in reminders} == {"24h", "2h"}
    assert len(calls) == 1  # уведомление клиенту вызвано (внутри — no-op: у клиента нет telegram)
    bid = body["id"]
    listed = client.get("/me/bookings", headers=h).json()
    assert [b["id"] for b in listed] == [bid]


def test_master_create_conflict_409(client):
    h, sid = setup_bookable(client)
    create_by_master(client, h, sid)
    r = create_by_master(client, h, sid, phone="+79009999999")
    assert r.status_code == 409


def test_master_create_foreign_service_404(client):
    h, sid = setup_bookable(client)
    h2 = auth_headers(client, email="other@example.com")
    r = client.post(
        "/me/bookings",
        json={"service_id": sid, "date": "2026-08-03", "time": "10:00",
              "name": "X", "phone": "+79000000000"},
        headers=h2,
    )
    assert r.status_code == 404


def test_list_bookings_isolation_and_filter(client):
    h, sid = setup_bookable(client)
    create_by_master(client, h, sid)
    h2 = auth_headers(client, email="other@example.com")
    assert client.get("/me/bookings", headers=h2).json() == []
    assert client.get("/me/bookings?status=cancelled", headers=h).json() == []
    assert len(client.get("/me/bookings?status=confirmed", headers=h).json()) == 1
