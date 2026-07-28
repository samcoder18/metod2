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
    assert client.get(f"/me/services/{sid}", headers=h2).status_code == 404
    assert client.patch(f"/me/services/{sid}", json={"price_rub": 1}, headers=h2).status_code == 404
    assert client.delete(f"/me/services/{sid}", headers=h2).status_code == 404


def test_service_validation_422(client):
    h = auth_headers(client)
    r = client.post(
        "/me/services", json={"name": "", "duration_min": 0, "price_rub": -5}, headers=h
    )
    assert r.status_code == 422
