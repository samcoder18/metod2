def auth_headers(client, email="oleg@example.com"):
    tokens = client.post(
        "/auth/register", json={"email": email, "password": "secret123"}
    ).json()
    return {"Authorization": f"Bearer {tokens['access_token']}"}


def test_me_requires_token(client):
    assert client.get("/me").status_code == 401


def test_me_rejects_refresh_token(client):
    tokens = client.post(
        "/auth/register", json={"email": "oleg@example.com", "password": "secret123"}
    ).json()
    r = client.get("/me", headers={"Authorization": f"Bearer {tokens['refresh_token']}"})
    assert r.status_code == 401


def test_me_returns_master(client):
    r = client.get("/me", headers=auth_headers(client))
    assert r.status_code == 200
    assert r.json()["email"] == "oleg@example.com"
    assert r.json()["timezone"] == "Europe/Moscow"
