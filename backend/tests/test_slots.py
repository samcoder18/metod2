from datetime import date, datetime, timezone

from app.core.slots import compute_free_windows, compute_slots

TZ = "Europe/Moscow"  # UTC+3
WORK = [(0, 600, 720)]  # понедельник 10:00–12:00
MONDAY = date(2026, 8, 3)  # понедельник
NOW = datetime(2026, 8, 1, 12, 0, tzinfo=timezone.utc)  # суббота до MONDAY


def test_basic_grid():
    slots = compute_slots(TZ, 60, 10, WORK, set(), [], MONDAY, NOW)
    assert slots == ["10:00", "10:30", "11:00"]


def test_time_off_day():
    assert compute_slots(TZ, 60, 10, WORK, {MONDAY}, [], MONDAY, NOW) == []


def test_no_working_hours():
    assert compute_slots(TZ, 60, 10, [], set(), [], MONDAY, NOW) == []


def test_other_weekday_empty():
    tuesday = date(2026, 8, 4)
    assert compute_slots(TZ, 60, 10, WORK, set(), [], tuesday, NOW) == []


def test_booking_blocks_with_buffer():
    # занято 10:30–11:40 МСК (60 мин сеанс + 10 буфер): старт 07:30 UTC
    busy_start = datetime(2026, 8, 3, 7, 30, tzinfo=timezone.utc)
    slots = compute_slots(TZ, 60, 10, WORK, set(), [(busy_start, 60)], MONDAY, NOW)
    assert slots == []


def test_past_slots_excluded():
    # «сейчас» — понедельник 10:45 МСК (07:45 UTC)
    now = datetime(2026, 8, 3, 7, 45, tzinfo=timezone.utc)
    slots = compute_slots(TZ, 60, 10, WORK, set(), [], MONDAY, now)
    assert slots == ["11:00"]


def test_duration_must_fit_window():
    # услуга 90 мин в окно 10:00–12:00
    slots = compute_slots(TZ, 90, 10, WORK, set(), [], MONDAY, NOW)
    assert slots == ["10:00", "10:30"]


def test_free_windows_empty_day():
    # рабочее окно 10:00–18:00, записей нет → одно окно на весь день
    windows = compute_free_windows(
        "Europe/Moscow", 0, [(0, 600, 1080)], set(), [],
        date(2026, 8, 3),  # понедельник
        datetime(2026, 7, 31, 12, 0, tzinfo=timezone.utc),
    )
    assert windows == [("10:00", "18:00")]


def test_free_windows_minus_bookings():
    # записи 12:00–13:00 и 15:00–16:00 (buffer 0) → три окна
    existing = [
        (datetime(2026, 8, 3, 9, 0, tzinfo=timezone.utc), 60),   # 12:00–13:00 мск
        (datetime(2026, 8, 3, 12, 0, tzinfo=timezone.utc), 60),  # 15:00–16:00 мск
    ]
    windows = compute_free_windows(
        "Europe/Moscow", 0, [(0, 600, 1080)], set(), existing,
        date(2026, 8, 3),
        datetime(2026, 7, 31, 12, 0, tzinfo=timezone.utc),
    )
    assert windows == [("10:00", "12:00"), ("13:00", "15:00"), ("16:00", "18:00")]


def test_free_windows_buffer_eats_window():
    # buffer 10 мин: запись 12:00–13:00 занимает 12:00–13:10
    existing = [(datetime(2026, 8, 3, 9, 0, tzinfo=timezone.utc), 60)]
    windows = compute_free_windows(
        "Europe/Moscow", 10, [(0, 600, 1080)], set(), existing,
        date(2026, 8, 3),
        datetime(2026, 7, 31, 12, 0, tzinfo=timezone.utc),
    )
    assert windows == [("10:00", "12:00"), ("13:10", "18:00")]


def test_free_windows_time_off():
    windows = compute_free_windows(
        "Europe/Moscow", 0, [(0, 600, 1080)], {date(2026, 8, 3)}, [],
        date(2026, 8, 3),
        datetime(2026, 7, 31, 12, 0, tzinfo=timezone.utc),
    )
    assert windows == []


def test_free_windows_today_clips_past():
    # «сейчас» — 12:30 мск в тот же день → прошедшая часть обрезается
    windows = compute_free_windows(
        "Europe/Moscow", 0, [(0, 600, 1080)], set(), [],
        date(2026, 8, 3),
        datetime(2026, 8, 3, 9, 30, tzinfo=timezone.utc),  # 12:30 мск
    )
    assert windows == [("12:30", "18:00")]


def test_free_windows_short_tail_dropped():
    # запись 17:30–17:45 оставляет хвост 17:45–18:00 (< 30 мин) → хвост отбрасывается
    existing = [(datetime(2026, 8, 3, 14, 30, tzinfo=timezone.utc), 15)]  # 17:30 мск
    windows = compute_free_windows(
        "Europe/Moscow", 0, [(0, 600, 1080)], set(), existing,
        date(2026, 8, 3),
        datetime(2026, 7, 31, 12, 0, tzinfo=timezone.utc),
    )
    assert windows == [("10:00", "17:30")]
