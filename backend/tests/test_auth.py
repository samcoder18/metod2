def register(client, email="oleg@example.com", password="secret123"):
    return client.post("/auth/register", json={"email": email, "password": password})


def test_register_returns_tokens(client):
    r = register(client)
    assert r.status_code == 201
    body = r.json()
    assert body["access_token"]
    assert body["refresh_token"]
    assert body["token_type"] == "bearer"


def test_register_duplicate_email_409(client):
    register(client)
    r = register(client)
    assert r.status_code == 409


def test_login_ok(client):
    register(client)
    r = client.post("/auth/login", json={"email": "oleg@example.com", "password": "secret123"})
    assert r.status_code == 200
    assert r.json()["access_token"]


def test_login_wrong_password_401(client):
    register(client)
    r = client.post("/auth/login", json={"email": "oleg@example.com", "password": "nope"})
    assert r.status_code == 401


def test_refresh_returns_new_pair(client):
    tokens = register(client).json()
    r = client.post("/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert r.status_code == 200
    assert r.json()["access_token"]


def test_refresh_rejects_access_token(client):
    tokens = register(client).json()
    r = client.post("/auth/refresh", json={"refresh_token": tokens["access_token"]})
    assert r.status_code == 401
