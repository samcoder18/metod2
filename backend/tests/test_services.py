from datetime import datetime, timezone

from app.models import Booking, Client
from tests.test_profile import auth_headers


def test_service_crud(client):
    h = auth_headers(client)
    r = client.post(
        "/me/services",
        json={"name": "Массаж спины", "duration_min": 60, "price_rub": 3500},
        headers=h,
    )
    assert r.status_code == 201
    sid = r.json()["id"]

    r = client.get("/me/services", headers=h)
    assert [s["name"] for s in r.json()] == ["Массаж спины"]

    r = client.get(f"/me/services/{sid}", headers=h)
    assert r.status_code == 200
    assert r.json()["duration_min"] == 60

    r = client.patch(f"/me/services/{sid}", json={"price_rub": 4000}, headers=h)
    assert r.status_code == 200
    assert r.json()["price_rub"] == 4000

    r = client.delete(f"/me/services/{sid}", headers=h)
    assert r.status_code == 204
    assert client.get("/me/services", headers=h).json() == []


def test_cannot_touch_foreign_service(client):
    h1 = auth_headers(client)
    sid = client.post(
        "/me/services",
        json={"name": "X", "duration_min": 30, "price_rub": 100},
        headers=h1,
    ).json()["id"]
    h2 = auth_headers(client, email="other@example.com")
    assert client.get("/me/services", headers=h2).json() == []
    assert client.get(f"/me/services/{sid}", headers=h2).status_code == 404
    assert client.patch(f"/me/services/{sid}", json={"price_rub": 1}, headers=h2).status_code == 404
    assert client.delete(f"/me/services/{sid}", headers=h2).status_code == 404


def test_service_validation_422(client):
    h = auth_headers(client)
    r = client.post(
        "/me/services", json={"name": "", "duration_min": 0, "price_rub": -5}, headers=h
    )
    assert r.status_code == 422


def test_service_duration_too_short_422(client):
    h = auth_headers(client)
    for duration in (0, 4):
        r = client.post(
            "/me/services",
            json={"name": "X", "duration_min": duration, "price_rub": 100},
            headers=h,
        )
        assert r.status_code == 422


def test_patch_service_ignores_null(client):
    h = auth_headers(client)
    sid = client.post(
        "/me/services",
        json={"name": "Массаж спины", "duration_min": 60, "price_rub": 3500},
        headers=h,
    ).json()["id"]

    r = client.patch(f"/me/services/{sid}", json={"price_rub": None}, headers=h)
    assert r.status_code == 200
    assert r.json()["price_rub"] == 3500


def test_delete_service_with_bookings_409(client, db):
    h = auth_headers(client)
    master_id = client.get("/me", headers=h).json()["id"]
    sid = client.post(
        "/me/services",
        json={"name": "X", "duration_min": 30, "price_rub": 100},
        headers=h,
    ).json()["id"]

    cl = Client(master_id=master_id, name="Иван", phone="+79001234567")
    db.add(cl)
    db.flush()
    db.add(
        Booking(
            master_id=master_id,
            client_id=cl.id,
            service_id=sid,
            starts_at=datetime(2026, 8, 1, 10, 0, tzinfo=timezone.utc),
            manage_token="tok-delete-guard-test",
        )
    )
    db.commit()

    r = client.delete(f"/me/services/{sid}", headers=h)
    assert r.status_code == 409


def test_service_description_roundtrip(client, db):
    h = auth_headers(client)
    r = client.post("/me/services", json={
        "name": "Массаж", "duration_min": 60, "price_rub": 3000,
        "description": "Классический шведский массаж всего тела",
    }, headers=h)
    assert r.status_code == 201
    sid = r.json()["id"]
    assert r.json()["description"].startswith("Классический")
    r2 = client.patch(f"/me/services/{sid}", json={"description": "Обновлённое"}, headers=h)
    assert r2.json()["description"] == "Обновлённое"


def test_patch_service_description_clearable(client):
    h = auth_headers(client)
    sid = client.post(
        "/me/services",
        json={"name": "Массаж", "duration_min": 60, "price_rub": 3000,
              "description": "Классический массаж"},
        headers=h,
    ).json()["id"]

    # явный null очищает description
    r = client.patch(f"/me/services/{sid}", json={"description": None}, headers=h)
    assert r.status_code == 200
    assert r.json()["description"] is None

    # omission (поле не передано) — не меняет значение
    client.patch(f"/me/services/{sid}", json={"description": "Снова заполнено"}, headers=h)
    r2 = client.patch(f"/me/services/{sid}", json={"price_rub": 3100}, headers=h)
    assert r2.json()["description"] == "Снова заполнено"
