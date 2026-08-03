import pytest

from app.core import notifications
from app.core.ratelimit import booking_limiter
from tests.test_public import add_service, future_weekday, setup_master


@pytest.fixture(autouse=True)
def reset_limiter():
    booking_limiter._hits.clear()
    yield
    booking_limiter._hits.clear()


def setup_bookable(client):
    """Мастер со slug anna, услуга 60 мин, понедельник 10:00–20:00."""
    h = setup_master(client)
    sid = add_service(client, h)
    client.put("/me/schedule", json=[{"weekday": 0, "start_min": 600, "end_min": 1200}], headers=h)
    # буфер 0, чтобы слоты вплотную (10:00, 11:00, …) не блокировали друг друга;
    # логика буфера покрыта отдельно в test_slots.py
    client.patch("/me/profile", json={"buffer_min": 0}, headers=h)
    return sid


def book(client, sid, time_str="10:00", phone="+79001111111", **extra):
    payload = {
        "service_id": sid, "date": future_weekday(0).isoformat(), "time": time_str,
        "name": "Анна", "phone": phone, "consent_pdn": True,
    }
    payload.update(extra)
    return client.post("/public/anna/bookings", json=payload)


def test_create_booking(client, monkeypatch):
    sid = setup_bookable(client)
    calls = []
    monkeypatch.setattr(notifications, "notify_master_new_booking",
                        lambda *args: calls.append(args))
    r = book(client, sid)
    assert r.status_code == 201
    body = r.json()
    assert body["status"] == "pending"
    assert body["manage_token"]
    assert body["service_name"] == "Массаж"
    assert len(calls) == 1  # мастер уведомлён о новой заявке


def test_client_reused_by_phone_and_consent_saved(client, db):
    sid = setup_bookable(client)
    book(client, sid, time_str="10:00")
    book(client, sid, time_str="11:00")
    from sqlalchemy import select
    from app.models import Client
    clients = db.scalars(select(Client)).all()
    assert len(clients) == 1
    assert len(clients[0].consents) == 2  # каждая запись фиксирует согласие


def test_slot_conflict_409(client):
    sid = setup_bookable(client)
    book(client, sid, time_str="10:00")
    r = book(client, sid, time_str="10:00", phone="+79002222222")
    assert r.status_code == 409


def test_foreign_service_404(client):
    sid = setup_bookable(client)
    h2 = setup_master(client, slug="boris")
    foreign_sid = add_service(client, h2)
    r = book(client, foreign_sid)
    assert r.status_code == 404
    assert sid != foreign_sid


def test_honeypot_400(client):
    sid = setup_bookable(client)
    r = book(client, sid, website="http://spam")
    assert r.status_code == 400


def test_consent_required_422(client):
    sid = setup_bookable(client)
    r = book(client, sid, consent_pdn=False)
    assert r.status_code == 422


def test_phone_rate_limit_429(client):
    sid = setup_bookable(client)
    times = ["10:00", "11:00", "12:00", "13:00", "14:00"]
    for t in times:
        assert book(client, sid, time_str=t).status_code == 201
    r = book(client, sid, time_str="15:00")
    assert r.status_code == 429
