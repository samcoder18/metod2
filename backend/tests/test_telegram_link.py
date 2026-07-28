from app.core.security import decode_token
from tests.test_profile import auth_headers


def test_telegram_link(client):
    h = auth_headers(client)
    r = client.get("/me/telegram-link", headers=h)
    assert r.status_code == 200
    url = r.json()["url"]
    assert url.startswith("https://t.me/")
    token = url.split("?start=m_", 1)[1]
    payload = decode_token(token)
    assert payload["kind"] == "bot_link"


def test_telegram_link_requires_auth(client):
    assert client.get("/me/telegram-link").status_code == 401
