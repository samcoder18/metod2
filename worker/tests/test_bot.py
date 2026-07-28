import json
from datetime import datetime, timedelta, timezone

import httpx
from sqlalchemy import select

from app.core.security import create_token
from app.models import Booking, Client, Master, Reminder, Service
from bot import handle_update

NOW = datetime(2026, 8, 1, 12, 0, tzinfo=timezone.utc)


def make_mock(captured):
    def handler(request: httpx.Request) -> httpx.Response:
        # json= в httpx экранирует не-ASCII — парсим тело обратно
        captured.append((request.url.path, json.loads(request.content)))
        return httpx.Response(200, json={"ok": True, "result": {"message_id": 1}})

    return httpx.Client(base_url="https://api.telegram.org/botTEST",
                        transport=httpx.MockTransport(handler))


def seed(db, master_tg=111, client_tg=222, status="pending"):
    master = Master(email="m@example.com", password_hash="x", slug="m",
                    telegram_id=master_tg)
    db.add(master)
    db.commit()
    svc = Service(master_id=master.id, name="Массаж", duration_min=60, price_rub=100)
    client = Client(master_id=master.id, name="Анна", phone="+7900",
                    telegram_id=client_tg, consents=[])
    db.add_all([svc, client])
    db.commit()
    booking = Booking(
        master_id=master.id, client_id=client.id, service_id=svc.id,
        starts_at=NOW + timedelta(hours=30), status=status,
        manage_token="tok-1",
    )
    db.add(booking)
    db.commit()
    return master, client, svc, booking


def start_update(chat_id, payload):
    return {"update_id": 1, "message": {
        "message_id": 1, "chat": {"id": chat_id}, "text": f"/start {payload}",
    }}


def callback_update(from_id, data, cb_id="cb1"):
    return {"update_id": 2, "callback_query": {
        "id": cb_id, "from": {"id": from_id}, "data": data,
        "message": {"chat": {"id": from_id}, "message_id": 5},
    }}


def texts_to(captured, chat_id):
    return [body["text"] for path, body in captured
            if path == "/botTEST/sendMessage" and body["chat_id"] == chat_id]


def test_start_links_master(db):
    master, *_ = seed(db)
    token = create_token(master.id, "bot_link", timedelta(days=7))
    captured = []
    handle_update(db, make_mock(captured), start_update(777, f"m_{token}"))
    assert db.get(Master, master.id).telegram_id == 777
    assert "подключён" in texts_to(captured, 777)[0]


def test_start_bad_master_token(db):
    master, *_ = seed(db)
    captured = []
    handle_update(db, make_mock(captured), start_update(777, "m_garbage"))
    assert db.get(Master, master.id).telegram_id == 111
    assert "устарела" in texts_to(captured, 777)[0]


def test_start_links_client(db):
    master, client, svc, booking = seed(db, client_tg=None)
    captured = []
    handle_update(db, make_mock(captured), start_update(888, "b_tok-1"))
    assert db.get(Client, client.id).telegram_id == 888
    assert "подключены" in texts_to(captured, 888)[0]


def test_callback_confirm_by_master(db):
    master, client, svc, booking = seed(db)
    captured = []
    handle_update(db, make_mock(captured), callback_update(111, f"c:{booking.id}"))
    assert db.get(Booking, booking.id).status == "confirmed"
    assert len(db.scalars(select(Reminder)).all()) == 2
    # клиент уведомлён о подтверждении
    assert "подтверждена" in texts_to(captured, 222)[0]


def test_callback_confirm_by_stranger_ignored(db):
    master, client, svc, booking = seed(db)
    captured = []
    handle_update(db, make_mock(captured), callback_update(999, f"c:{booking.id}"))
    assert db.get(Booking, booking.id).status == "pending"


def test_callback_reject_by_master(db):
    master, client, svc, booking = seed(db)
    captured = []
    handle_update(db, make_mock(captured), callback_update(111, f"r:{booking.id}"))
    assert db.get(Booking, booking.id).status == "cancelled"
    assert "отменена" in texts_to(captured, 222)[0]


def test_callback_already_processed(db):
    master, client, svc, booking = seed(db, status="cancelled")
    captured = []
    handle_update(db, make_mock(captured), callback_update(111, f"c:{booking.id}"))
    assert db.get(Booking, booking.id).status == "cancelled"
    assert captured[0][0] == "/botTEST/answerCallbackQuery"
    assert "уже обработана" in captured[0][1]["text"]


def test_callback_client_cancel(db):
    master, client, svc, booking = seed(db, status="confirmed")
    captured = []
    handle_update(db, make_mock(captured), callback_update(222, f"x:{booking.id}"))
    assert db.get(Booking, booking.id).status == "cancelled"
    # мастер уведомлён об отмене
    assert "отменил" in texts_to(captured, 111)[0]


def test_non_text_message_gets_hint(db):
    captured = []
    update = {"update_id": 3, "message": {"message_id": 2, "chat": {"id": 555}}}
    handle_update(db, make_mock(captured), update)
    assert "Перейдите по ссылке" in texts_to(captured, 555)[0]


def test_callback_client_cancel_by_stranger_ignored(db):
    master, client, svc, booking = seed(db, status="confirmed")
    captured = []
    handle_update(db, make_mock(captured), callback_update(999, f"x:{booking.id}"))
    assert db.get(Booking, booking.id).status == "confirmed"
