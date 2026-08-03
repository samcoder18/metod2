import pytest

from app.core import notifications
from app.core.ratelimit import booking_limiter
from tests.test_public import future_weekday
from tests.test_public_booking import book, setup_bookable


@pytest.fixture(autouse=True)
def reset_limiter():
    booking_limiter._hits.clear()
    yield
    booking_limiter._hits.clear()


def test_manage_get(client):
    sid = setup_bookable(client)
    token = book(client, sid).json()["manage_token"]
    r = client.get(f"/public/booking/{token}")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "pending"
    assert body["service_name"] == "Массаж"
    assert body["client_name"] == "Анна"


def test_manage_get_bad_token_404(client):
    assert client.get("/public/booking/nope").status_code == 404


def test_manage_cancel(client, monkeypatch):
    sid = setup_bookable(client)
    calls = []
    monkeypatch.setattr(notifications, "notify_master_booking_cancelled",
                        lambda *args: calls.append(args))
    token = book(client, sid).json()["manage_token"]
    r = client.post(f"/public/booking/{token}/cancel")
    assert r.status_code == 200
    assert r.json()["status"] == "cancelled"
    assert len(calls) == 1  # мастер уведомлён об отмене
    # повторная отмена — 409
    assert client.post(f"/public/booking/{token}/cancel").status_code == 409
    # слот освободился: снова можно записаться на то же время
    r = client.post(
        "/public/anna/bookings",
        json={"service_id": sid, "date": future_weekday(0).isoformat(), "time": "10:00",
              "name": "Борис", "phone": "+79003333333", "consent_pdn": True},
    )
    assert r.status_code == 201
