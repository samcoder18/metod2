from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from sqlalchemy import select

from app.models import Booking, Client, Master, Service, TimeOff, WorkingHours
from tests.test_profile import auth_headers

TZ = ZoneInfo("Europe/Moscow")


def _make_master(db, email="oleg@example.com"):
    master = db.scalar(select(Master).where(Master.email == email))
    # рабочие часы на все дни недели 08:00–20:00, buffer 0
    for wd in range(7):
        db.add(WorkingHours(master_id=master.id, weekday=wd, start_min=480, end_min=1200))
    master.buffer_min = 0
    db.commit()
    return master


def _add_booking(db, master, client_obj, service, starts_at, status="confirmed"):
    b = Booking(
        master_id=master.id, client_id=client_obj.id, service_id=service.id,
        # SQLite хранит naive datetime — приводим к UTC, как в боевом коде
        starts_at=starts_at.astimezone(timezone.utc), status=status, source="self",
        manage_token=f"tok-{starts_at.timestamp()}-{client_obj.id}",
    )
    db.add(b)
    db.commit()
    return b


def _setup(db, client):
    h = auth_headers(client)
    master = _make_master(db)
    service = Service(master_id=master.id, name="Массаж", duration_min=60, price_rub=3000)
    db.add(service)
    db.commit()
    return h, master, service


def test_stats_empty(client, db):
    h, master, _ = _setup(db, client)
    r = client.get("/me/stats", headers=h)
    assert r.status_code == 200
    data = r.json()
    assert data["today"]["count"] == 0
    assert data["today"]["next_booking"] is None
    assert data["week"] == {"bookings_count": 0, "revenue_rub": 0, "occupancy_pct": 0}
    assert data["clients"] == {"new_30d": 0, "repeat_share_pct": 0, "sleeping": []}
    assert data["pending_requests"] == 0


def test_stats_today_and_week(client, db):
    h, master, service = _setup(db, client)
    now = datetime.now(timezone.utc)
    cl = Client(master_id=master.id, name="Анна", phone="+7999", consents=[])
    db.add(cl)
    db.commit()
    # записи строго в будущем относительно now — без привязки к времени суток
    first = now + timedelta(hours=1)
    second = now + timedelta(hours=2)
    third = first + timedelta(days=1)
    _add_booking(db, master, cl, service, first)
    _add_booking(db, master, cl, service, second)
    _add_booking(db, master, cl, service, third)
    _add_booking(db, master, cl, service, third + timedelta(hours=2), status="cancelled")
    r = client.get("/me/stats", headers=h)
    data = r.json()
    # ожидания вычисляем из фактических дат: край полуночи и граница недели
    today = now.astimezone(TZ).date()
    monday = today - timedelta(days=today.weekday())
    week_start = datetime.combine(monday, datetime.min.time(), tzinfo=TZ).astimezone(timezone.utc)
    week_end = week_start + timedelta(days=7)
    expected_today = sum(1 for b in (first, second) if b.astimezone(TZ).date() == today)
    assert data["today"]["count"] == expected_today
    assert len(data["today"]["upcoming"]) == expected_today
    if expected_today:
        assert data["today"]["next_booking"]["client_name"] == "Анна"
    else:
        # обе записи ушли за полночь (край 23:xx) — сегодня записей нет
        assert data["today"]["next_booking"] is None
    in_week = [b for b in (first, second, third) if week_start <= b < week_end]
    assert data["week"]["bookings_count"] == len(in_week)  # cancelled не считается
    assert data["week"]["revenue_rub"] == 3000 * len(in_week)
    # N записей × 60 мин / (7 дней × 12 ч × 60 мин)
    assert data["week"]["occupancy_pct"] == round(100 * len(in_week) * 60 / (7 * 12 * 60))


def test_stats_clients(client, db):
    h, master, service = _setup(db, client)
    now = datetime.now(timezone.utc)
    # новый клиент: первая запись 5 дней назад
    new_c = Client(master_id=master.id, name="Новый", phone="+7911", consents=[])
    # уснувший: один done-визит 90 дней назад
    old_c = Client(master_id=master.id, name="Старый", phone="+7922", consents=[])
    # повторный: два done визита за 30 дней
    rep_c = Client(master_id=master.id, name="Повторный", phone="+7933", consents=[])
    db.add_all([new_c, old_c, rep_c])
    db.commit()
    _add_booking(db, master, new_c, service, now - timedelta(days=5))
    _add_booking(db, master, old_c, service, now - timedelta(days=90), status="done")
    _add_booking(db, master, rep_c, service, now - timedelta(days=20), status="done")
    _add_booking(db, master, rep_c, service, now - timedelta(days=10), status="done")
    r = client.get("/me/stats", headers=h)
    data = r.json()["clients"]
    assert data["new_30d"] == 2  # «Новый» и «Повторный» (первая запись < 30 дней)
    assert data["repeat_share_pct"] == 50  # 1 из 2 клиентов с done-визитами
    assert [s["name"] for s in data["sleeping"]] == ["Старый"]


def test_stats_pending_requests(client, db):
    h, master, service = _setup(db, client)
    now = datetime.now(timezone.utc)
    cl = Client(master_id=master.id, name="Анна", phone="+7999", consents=[])
    db.add(cl)
    db.commit()
    _add_booking(db, master, cl, service, now + timedelta(days=1), status="pending")
    _add_booking(db, master, cl, service, now + timedelta(days=2), status="pending")
    _add_booking(db, master, cl, service, now + timedelta(days=3), status="confirmed")
    r = client.get("/me/stats", headers=h)
    assert r.json()["pending_requests"] == 2


def test_stats_tenant_isolation(client, db):
    h, master, service = _setup(db, client)
    now = datetime.now(timezone.utc)
    cl = Client(master_id=master.id, name="Анна", phone="+7999", consents=[])
    db.add(cl)
    db.commit()
    _add_booking(db, master, cl, service, now + timedelta(days=1))
    # второй мастер — пустая статистика, несмотря на данные первого
    h2 = auth_headers(client, email="other@example.com")
    _make_master(db, email="other@example.com")
    r = client.get("/me/stats", headers=h2)
    data = r.json()
    assert data["week"]["bookings_count"] == 0
    assert data["week"]["revenue_rub"] == 0
    assert data["pending_requests"] == 0


def test_free_windows_endpoint(client, db):
    h, master, service = _setup(db, client)
    now = datetime.now(timezone.utc)
    today = now.astimezone(TZ).date()
    cl = Client(master_id=master.id, name="Анна", phone="+7999", consents=[])
    db.add(cl)
    db.commit()
    # запись на весь рабочий день завтра → окон нет
    tomorrow = today + timedelta(days=1)
    start = datetime.combine(tomorrow, datetime.min.time(), tzinfo=TZ) + timedelta(hours=8)
    for i in range(12):
        _add_booking(db, master, cl, service, start + timedelta(hours=i))
    r = client.get(f"/me/free-windows?date={tomorrow.isoformat()}", headers=h)
    assert r.status_code == 200
    assert r.json() == {"date": tomorrow.isoformat(), "windows": []}


def test_free_windows_time_off(client, db):
    h, master, _ = _setup(db, client)
    today = datetime.now(timezone.utc).astimezone(TZ).date()
    db.add(TimeOff(master_id=master.id, date=today + timedelta(days=2)))
    db.commit()
    r = client.get(f"/me/free-windows?date={(today + timedelta(days=2)).isoformat()}", headers=h)
    assert r.json()["windows"] == []


def test_free_windows_tenant_isolation(client, db):
    h, master, service = _setup(db, client)
    today = datetime.now(timezone.utc).astimezone(TZ).date()
    tomorrow = today + timedelta(days=1)
    cl = Client(master_id=master.id, name="Анна", phone="+7999", consents=[])
    db.add(cl)
    db.commit()
    # у первого мастера завтра весь день занят
    start = datetime.combine(tomorrow, datetime.min.time(), tzinfo=TZ) + timedelta(hours=8)
    for i in range(12):
        _add_booking(db, master, cl, service, start + timedelta(hours=i))
    # у второго мастера (без записей) окна есть
    h2 = auth_headers(client, email="other@example.com")
    _make_master(db, email="other@example.com")
    r = client.get(f"/me/free-windows?date={tomorrow.isoformat()}", headers=h2)
    assert r.json()["windows"] == [["08:00", "20:00"]]
