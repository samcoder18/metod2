from sqlalchemy import select

from tests.test_bookings import create_by_master, setup_bookable


def test_clients_list_and_search(client):
    h, sid = setup_bookable(client)
    bid = create_by_master(client, h, sid, name="Анна", phone="+79001111111").json()["id"]
    create_by_master(client, h, sid, time_str="11:00", name="Борис", phone="+79002222222")
    # visits считает только завершённые (done) записи — завершаем запись Анны
    client.post(f"/me/bookings/{bid}/done", json={"text": "все ок", "flags": []}, headers=h)
    r = client.get("/me/clients", headers=h)
    assert r.status_code == 200
    names = [c["name"] for c in r.json()]
    assert names == ["Анна", "Борис"]
    # SQLite LOWER() регистронезависим только для ASCII — ищем в точном регистре;
    # на PostgreSQL ilike покрывает и «борис»
    found = client.get("/me/clients?query=Борис", headers=h).json()
    assert [c["name"] for c in found] == ["Борис"]
    found = client.get("/me/clients?query=2222", headers=h).json()
    assert [c["name"] for c in found] == ["Борис"]
    anna = [c for c in r.json() if c["name"] == "Анна"][0]
    assert anna["visits"] == 1
    assert anna["telegram_connected"] is False


def test_clients_isolation(client):
    h, sid = setup_bookable(client)
    create_by_master(client, h, sid)
    cid = client.get("/me/clients", headers=h).json()[0]["id"]
    h2 = client.post("/auth/register", json={"email": "o2@example.com", "password": "secret123"})
    h2 = {"Authorization": f"Bearer {h2.json()['access_token']}"}
    assert client.get("/me/clients", headers=h2).json() == []
    assert client.get(f"/me/clients/{cid}", headers=h2).status_code == 404
    assert client.post(f"/me/clients/{cid}/notes", json={"text": "x"}, headers=h2).status_code == 404


def test_client_detail_with_history_and_notes(client):
    h, sid = setup_bookable(client)
    bid = create_by_master(client, h, sid).json()["id"]
    cid = client.get("/me/clients", headers=h).json()[0]["id"]
    client.post(f"/me/bookings/{bid}/done",
                json={"text": "спина лучше", "flags": []}, headers=h)
    r = client.get(f"/me/clients/{cid}", headers=h)
    assert r.status_code == 200
    body = r.json()
    assert body["name"] == "Анна"
    assert [b["status"] for b in body["history"]] == ["done"]
    assert body["history"][0]["service_name"] == "Массаж"
    assert [n["text"] for n in body["notes"]] == ["спина лучше"]


def test_create_note(client, db):
    h, sid = setup_bookable(client)
    create_by_master(client, h, sid)
    cid = client.get("/me/clients", headers=h).json()[0]["id"]
    r = client.post(
        f"/me/clients/{cid}/notes",
        json={"text": "грыжа L4", "flags": ["contraindication"]},
        headers=h,
    )
    assert r.status_code == 201
    assert r.json()["text"] == "грыжа L4"
    assert r.json()["flags"] == ["contraindication"]
    from app.models import ClientNote
    note = db.scalar(select(ClientNote).where(ClientNote.text_encrypted.isnot(None)))
    assert "грыжа" not in note.text_encrypted


def test_note_unknown_flag_422(client):
    h, sid = setup_bookable(client)
    create_by_master(client, h, sid)
    cid = client.get("/me/clients", headers=h).json()[0]["id"]
    r = client.post(
        f"/me/clients/{cid}/notes",
        json={"text": "тест", "flags": ["x"]},
        headers=h,
    )
    assert r.status_code == 422
