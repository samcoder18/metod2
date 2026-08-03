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


def test_review_model_defaults(db):
    from app.models import Review
    master = Master(email="r@example.com", password_hash="x")
    db.add(master)
    db.commit()
    service = Service(master_id=master.id, name="М", duration_min=60, price_rub=100,
                      description="Описание")
    db.add(service)
    db.commit()
    client_obj = Client(master_id=master.id, name="А", phone="+7", consents=[])
    db.add(client_obj)
    db.commit()
    booking = Booking(master_id=master.id, client_id=client_obj.id, service_id=service.id,
                      starts_at=datetime(2027, 1, 1, 10, 0, tzinfo=timezone.utc),
                      status="done", source="self", manage_token="mt-1")
    db.add(booking)
    db.commit()
    review = Review(master_id=master.id, booking_id=booking.id, client_name="Анна С.",
                    token="tok-1")
    db.add(review)
    db.commit()
    assert review.id is not None
    assert review.status == "pending"
    assert review.rating is None
    assert review.submitted_at is None
    assert service.description == "Описание"
    # новые поля мастера
    master.bio = "О себе"
    master.city = "Москва"
    master.experience_years = 5
    master.photo_url = "/uploads/m1.webp"
    db.commit()
    db.refresh(master)
    assert master.city == "Москва" and master.experience_years == 5
