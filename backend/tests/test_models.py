from datetime import datetime, timezone

from app.models import (
    Master, Service, WorkingHours, TimeOff, Client, ClientNote, Booking, Reminder,
)


def test_create_full_graph(db):
    master = Master(email="a@b.c", password_hash="x")
    db.add(master)
    db.commit()

    assert master.telegram_connected is False

    svc = Service(master_id=master.id, name="Массаж спины", duration_min=60, price_rub=3500)
    hours = WorkingHours(master_id=master.id, weekday=0, start_min=600, end_min=1200)
    off = TimeOff(master_id=master.id, date=datetime(2026, 8, 1).date())
    client = Client(master_id=master.id, name="Анна", phone="+79001234567", consents=[])
    db.add_all([svc, hours, off, client])
    db.commit()

    booking = Booking(
        master_id=master.id, client_id=client.id, service_id=svc.id,
        starts_at=datetime(2026, 8, 2, 12, 0, tzinfo=timezone.utc),
        manage_token="tok-1",
    )
    db.add(booking)
    db.commit()

    note = ClientNote(
        master_id=master.id, client_id=client.id, booking_id=booking.id,
        text_encrypted="encrypted-blob", flags=["contraindication"],
    )
    reminder = Reminder(booking_id=booking.id, kind="24h", send_at=booking.starts_at)
    db.add_all([note, reminder])
    db.commit()

    assert db.get(Service, svc.id).master_id == master.id
    assert db.get(Booking, booking.id).status == "pending"
    assert db.get(Booking, booking.id).source == "self"
    assert db.get(Reminder, reminder.id).status == "pending"
    assert db.get(Client, client.id).telegram_id is None
