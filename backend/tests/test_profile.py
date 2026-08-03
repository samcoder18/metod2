from sqlalchemy import select

from app.models import Master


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
    assert "password_hash" not in r.json()
    assert r.json()["telegram_connected"] is False


def test_me_rejects_garbage_token(client):
    r = client.get("/me", headers={"Authorization": "Bearer not.a.token"})
    assert r.status_code == 401


def test_me_rejects_deleted_master(client, db):
    headers = auth_headers(client, email="deleted@example.com")
    master = db.scalar(select(Master).where(Master.email == "deleted@example.com"))
    db.delete(master)
    db.commit()
    r = client.get("/me", headers=headers)
    assert r.status_code == 401


def test_set_profile_and_slug(client):
    h = auth_headers(client)
    r = client.patch(
        "/me/profile",
        json={"practice_name": "Метод Куциева", "slug": "kutiev", "buffer_min": 15},
        headers=h,
    )
    assert r.status_code == 200
    body = r.json()
    assert body["slug"] == "kutiev"
    assert body["practice_name"] == "Метод Куциева"
    assert body["buffer_min"] == 15


def test_invalid_slug_422(client):
    h = auth_headers(client)
    r = client.patch("/me/profile", json={"slug": "Bad Slug!"}, headers=h)
    assert r.status_code == 422


def test_duplicate_slug_409(client):
    h1 = auth_headers(client)
    client.patch("/me/profile", json={"slug": "taken"}, headers=h1)
    h2 = auth_headers(client, email="other@example.com")
    r = client.patch("/me/profile", json={"slug": "taken"}, headers=h2)
    assert r.status_code == 409


def test_same_slug_kept_by_owner(client):
    h = auth_headers(client)
    client.patch("/me/profile", json={"slug": "mine"}, headers=h)
    r = client.patch("/me/profile", json={"slug": "mine", "practice_name": "Новое"}, headers=h)
    assert r.status_code == 200


def test_reserved_slug_422(client):
    h = auth_headers(client)
    r = client.patch("/me/profile", json={"slug": "booking"}, headers=h)
    assert r.status_code == 422
    assert r.json()["detail"] == "slug_reserved"
    assert client.get("/me", headers=h).json()["slug"] is None


def test_invalid_timezone_422(client):
    h = auth_headers(client)
    r = client.patch("/me/profile", json={"timezone": "Mars/Olympus"}, headers=h)
    assert r.status_code == 422


def test_valid_timezone_200(client):
    h = auth_headers(client)
    r = client.patch("/me/profile", json={"timezone": "Asia/Novosibirsk"}, headers=h)
    assert r.status_code == 200
    assert r.json()["timezone"] == "Asia/Novosibirsk"


def test_null_timezone_ignored(client):
    h = auth_headers(client)
    r = client.patch("/me/profile", json={"timezone": None}, headers=h)
    assert r.status_code == 200
    assert r.json()["timezone"] == "Europe/Moscow"


def test_profile_duration_bounds(client):
    h = auth_headers(client)
    assert client.patch("/me/profile", json={"default_duration_min": 0}, headers=h).status_code == 422
    assert client.patch("/me/profile", json={"default_duration_min": 481}, headers=h).status_code == 422
    assert client.patch("/me/profile", json={"buffer_min": 500}, headers=h).status_code == 422
    r = client.patch("/me/profile", json={"buffer_min": 0, "default_duration_min": 5}, headers=h)
    assert r.status_code == 200
    assert r.json()["buffer_min"] == 0
    assert r.json()["default_duration_min"] == 5


def test_profile_update_new_fields(client, db):
    h = auth_headers(client)
    r = client.patch("/me/profile", json={
        "bio": "Массажист с 10-летним стажем",
        "city": "Москва",
        "experience_years": 10,
    }, headers=h)
    assert r.status_code == 200
    data = r.json()
    assert data["bio"].startswith("Массажист")
    assert data["city"] == "Москва"
    assert data["experience_years"] == 10
    # явный null очищает очищаемые поля
    r2 = client.patch("/me/profile", json={"bio": None}, headers=h)
    assert r2.json()["bio"] is None
    # omission (поле не передано) — не меняет значение
    r3 = client.patch("/me/profile", json={"city": "Тверь"}, headers=h)
    assert r3.json()["city"] == "Тверь"
    assert r3.json()["experience_years"] == 10
    # null очищает и остальные очищаемые поля
    r4 = client.patch("/me/profile", json={"city": None, "experience_years": None}, headers=h)
    assert r4.json()["city"] is None
    assert r4.json()["experience_years"] is None


def test_profile_photo_upload(client, db, tmp_path, monkeypatch):
    from app.config import settings
    monkeypatch.setattr(settings, "uploads_dir", str(tmp_path))
    h = auth_headers(client)
    import io
    from PIL import Image
    buf = io.BytesIO()
    Image.new("RGB", (800, 600), (200, 150, 100)).save(buf, "PNG")
    buf.seek(0)
    r = client.post("/me/profile/photo", files={"file": ("photo.png", buf, "image/png")}, headers=h)
    assert r.status_code == 200
    assert r.json()["photo_url"].startswith("/uploads/m")
    # файл сохранён и уменьшен до 512px
    files = list(tmp_path.iterdir())
    assert len(files) == 1
    img = Image.open(files[0])
    assert max(img.size) <= 512
    assert img.format == "WEBP"


def test_profile_photo_invalid_type(client, db):
    h = auth_headers(client)
    r = client.post("/me/profile/photo",
                    files={"file": ("x.txt", b"hello", "text/plain")}, headers=h)
    assert r.status_code == 422
    assert r.json()["detail"] == "invalid_image"
