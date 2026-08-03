from datetime import timedelta

from sqlalchemy import select

from app.core import notifications
from app.models import Booking, Client, Reminder, Review
from tests.test_profile import auth_headers
from tests.test_public import add_service, future_weekday, setup_master


def setup_bookable(client):
    h = setup_master(client)
    sid = add_service(client, h)
    client.put("/me/schedule", json=[{"weekday": 0, "start_min": 600, "end_min": 1200}], headers=h)
    # буфер 0, чтобы записи вплотную (10:00, 11:00) не блокировали друг друга;
    # логика буфера покрыта отдельно в test_slots.py
    client.patch("/me/profile", json={"buffer_min": 0}, headers=h)
    return h, sid


def create_by_master(client, h, sid, time_str="10:00", **extra):
    payload = {
        "service_id": sid, "date": future_weekday(0).isoformat(), "time": time_str,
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
        json={"service_id": sid, "date": future_weekday(0).isoformat(), "time": "10:00",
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


def test_list_bookings_date_filters(client):
    h, sid = setup_bookable(client)
    create_by_master(client, h, sid)  # будущий понедельник, 10:00 МСК
    day = future_weekday(0)
    next_day = (day + timedelta(days=1)).isoformat()
    prev_day = (day - timedelta(days=1)).isoformat()
    day = day.isoformat()
    r = client.get(f"/me/bookings?date_from={day}&date_to={day}", headers=h)
    assert len(r.json()) == 1
    assert client.get(f"/me/bookings?date_from={next_day}", headers=h).json() == []
    assert client.get(f"/me/bookings?date_to={prev_day}", headers=h).json() == []


def book_pending(client, h, sid, time_str="10:00"):
    """Публичная заявка pending от slug-мастера anna."""
    r = client.post(
        "/public/anna/bookings",
        json={"service_id": sid, "date": future_weekday(0).isoformat(), "time": time_str,
              "name": "Анна", "phone": "+79001111111", "consent_pdn": True},
    )
    assert r.status_code == 201
    return r.json()["manage_token"]


def booking_id_by_token(db, token):
    return db.scalar(select(Booking).where(Booking.manage_token == token)).id


def test_confirm_pending(client, db, monkeypatch):
    h, sid = setup_bookable(client)
    calls = []
    monkeypatch.setattr(notifications, "notify_client_confirmed",
                        lambda *args: calls.append(args))
    token = book_pending(client, h, sid)
    bid = booking_id_by_token(db, token)
    r = client.post(f"/me/bookings/{bid}/confirm", headers=h)
    assert r.status_code == 200
    assert r.json()["status"] == "confirmed"
    assert len(db.scalars(select(Reminder)).all()) == 2
    assert len(calls) == 1


def test_confirm_twice_409(client, db):
    h, sid = setup_bookable(client)
    token = book_pending(client, h, sid)
    bid = booking_id_by_token(db, token)
    client.post(f"/me/bookings/{bid}/confirm", headers=h)
    assert client.post(f"/me/bookings/{bid}/confirm", headers=h).status_code == 409


def test_cancel_notifies_client(client, db, monkeypatch):
    h, sid = setup_bookable(client)
    calls = []
    monkeypatch.setattr(notifications, "notify_client_cancelled",
                        lambda *args: calls.append(args))
    token = book_pending(client, h, sid)
    bid = booking_id_by_token(db, token)
    r = client.post(f"/me/bookings/{bid}/cancel", headers=h)
    assert r.status_code == 200
    assert r.json()["status"] == "cancelled"
    assert len(calls) == 1


def test_done_with_encrypted_note(client, db):
    h, sid = setup_bookable(client)
    bid = create_by_master(client, h, sid).json()["id"]
    r = client.post(
        f"/me/bookings/{bid}/done",
        json={"text": "жаловалась на шею", "flags": ["contraindication"]},
        headers=h,
    )
    assert r.status_code == 200
    assert r.json()["status"] == "done"
    from app.models import ClientNote
    note = db.scalar(select(ClientNote))
    assert "шею" not in note.text_encrypted  # в БД — шифротекст
    from app.core.encryption import decrypt_text
    assert decrypt_text(note.text_encrypted) == "жаловалась на шею"
    assert note.flags == ["contraindication"]
    assert note.booking_id == bid


def test_no_show(client):
    h, sid = setup_bookable(client)
    bid = create_by_master(client, h, sid).json()["id"]
    r = client.post(f"/me/bookings/{bid}/no_show", headers=h)
    assert r.status_code == 200
    assert r.json()["status"] == "no_show"


def test_done_unknown_flag_422(client):
    h, sid = setup_bookable(client)
    bid = create_by_master(client, h, sid).json()["id"]
    r = client.post(
        f"/me/bookings/{bid}/done",
        json={"text": "заметка", "flags": ["x"]},
        headers=h,
    )
    assert r.status_code == 422


def test_transitions_foreign_booking_404(client, db):
    h, sid = setup_bookable(client)
    token = book_pending(client, h, sid)
    bid = booking_id_by_token(db, token)
    h2 = auth_headers(client, email="other@example.com")
    for action in ("confirm", "cancel", "done", "no_show"):
        assert client.post(f"/me/bookings/{bid}/{action}", headers=h2).status_code == 404


def test_done_creates_review_and_reminder(client, db, monkeypatch):
    h, sid = setup_bookable(client)
    monkeypatch.setattr(notifications, "notify_client_confirmed", lambda *a: None)
    r = create_by_master(client, h, sid)
    bid = r.json()["id"]
    # клиенту без telegram_id — запрос отзыва НЕ создаётся
    r2 = client.post(f"/me/bookings/{bid}/done", json={}, headers=h)
    assert r2.status_code == 200
    assert db.scalar(select(Review).where(Review.booking_id == bid)) is None

    # клиенту с telegram_id — создаются Review и Reminder kind="review"
    r3 = create_by_master(client, h, sid, time_str="11:00")
    bid2 = r3.json()["id"]
    booking2 = db.get(Booking, bid2)
    cl = db.get(Client, booking2.client_id)
    cl.telegram_id = 12345
    db.commit()
    r4 = client.post(f"/me/bookings/{bid2}/done", json={}, headers=h)
    assert r4.status_code == 200
    review = db.scalar(select(Review).where(Review.booking_id == bid2))
    assert review is not None
    assert review.status == "pending"
    assert review.submitted_at is None
    assert review.token
    rem = db.scalar(select(Reminder).where(Reminder.booking_id == bid2, Reminder.kind == "review"))
    assert rem is not None
    assert rem.status == "pending"
    # send_at = starts_at + duration (60 мин) + 2h
    from app.core.slots import as_utc
    assert as_utc(rem.send_at) == as_utc(booking2.starts_at) + timedelta(minutes=60 + 120)
