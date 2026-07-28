"""Воркер платформы: планировщик напоминаний + long-polling Telegram-бота.

Запуск (из каталога worker/, активен общий venv бэкенда):
    python main.py
Требуемые env: BOOKING_DATABASE_URL, BOOKING_TELEGRAM_BOT_TOKEN.
"""

import pathlib
import sys
import threading

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "backend"))

from apscheduler.schedulers.blocking import BlockingScheduler  # noqa: E402

from app.core.telegram import make_client  # noqa: E402
from app.db import SessionLocal  # noqa: E402

from bot import poll_loop  # noqa: E402
from reminders_job import send_due_reminders  # noqa: E402


def main() -> None:
    tg = make_client()
    stop = threading.Event()
    thread = threading.Thread(target=poll_loop, args=(SessionLocal, tg, stop), daemon=True)
    thread.start()
    scheduler = BlockingScheduler()
    scheduler.add_job(send_due_reminders, "interval", minutes=1, args=[SessionLocal, tg])
    try:
        scheduler.start()
    finally:
        stop.set()
        tg.close()


if __name__ == "__main__":
    main()
