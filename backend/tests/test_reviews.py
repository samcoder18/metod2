from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from app.models import Booking, Client, Master, Review, Service
from tests.test_profile import auth_headers


def _setup(client, db, email="oleg@example.com"):
    h = auth_headers(client, email=email)
    master = db.scalar(select(Master).where(Master.email == email))
    master.slug = f"slug-{master.id}"
    master.practice_name = "Студия"
    service = Service(master_id=master.id, name="Массаж", duration_min=60, price_rub=3000)
    db.add(service)
    db.commit()
    cl = Client(master_id=master.id, name="Анна Смирнова", phone="+7999", consents=[])
    db.add(cl)
    db.commit()
    booking = Booking(master_id=master.id, client_id=cl.id, service_id=service.id,
                      starts_at=datetime(2027, 1, 1, 10, 0, tzinfo=timezone.utc),
                      status="done", source="self", manage_token=f"mt-{master.id}")
    db.add(booking)
    db.commit()
    review = Review(master_id=master.id, booking_id=booking.id,
                    client_name=cl.name, token=f"rt-{master.id}")
    db.add(review)
    db.commit()
    return h, master, review


def test_review_form_read(client, db):
    _, _, review = _setup(client, db)
    r = client.get(f"/public/review/{review.token}")
    assert r.status_code == 200
    assert r.json()["master_name"] == "Студия"
    assert r.json()["already_submitted"] is False


def test_review_form_unknown_token_404(client, db):
    assert client.get("/public/review/nope").status_code == 404


def test_review_submit(client, db):
    _, master, review = _setup(client, db)
    r = client.post(f"/public/review/{review.token}",
                    json={"rating": 5, "text": "Отлично!"})
    assert r.status_code == 200
    db.refresh(review)
    assert review.rating == 5 and review.text == "Отлично!"
    assert review.submitted_at is not None
    assert review.status == "pending"  # ждёт модерации
    # повторная отправка — 409
    r2 = client.post(f"/public/review/{review.token}", json={"rating": 4})
    assert r2.status_code == 409
    # форма после отправки
    assert client.get(f"/public/review/{review.token}").json()["already_submitted"] is True


def test_review_submit_rating_validation(client, db):
    _, _, review = _setup(client, db)
    r = client.post(f"/public/review/{review.token}", json={"rating": 6})
    assert r.status_code == 422


def test_reviews_moderation_flow(client, db):
    h, master, review = _setup(client, db)
    client.post(f"/public/review/{review.token}", json={"rating": 5, "text": "Супер"})
    # список в кабинете
    r = client.get("/me/reviews", headers=h)
    assert len(r.json()) == 1
    item = r.json()[0]
    assert item["status"] == "pending"
    assert item["rating"] == 5
    # публике не виден до модерации
    pub = client.get(f"/public/{master.slug}/reviews")
    assert pub.json() == []
    # публикация
    r2 = client.post(f"/me/reviews/{review.id}/publish", headers=h)
    assert r2.json()["status"] == "published"
    pub2 = client.get(f"/public/{master.slug}/reviews").json()
    assert len(pub2) == 1
    assert pub2[0]["name"] == "Анна С."  # сокращённое имя
    assert pub2[0]["rating"] == 5
    # агрегаты в публичном мастере
    m = client.get(f"/public/{master.slug}").json()
    assert m["rating_avg"] == 5.0
    assert m["reviews_count"] == 1
    # скрытие
    client.post(f"/me/reviews/{review.id}/hide", headers=h)
    assert client.get(f"/public/{master.slug}/reviews").json() == []
    assert client.get(f"/public/{master.slug}").json()["reviews_count"] == 0


def test_reviews_tenant_isolation(client, db):
    h, master, review = _setup(client, db)
    h2 = auth_headers(client, email="other@example.com")
    assert client.get("/me/reviews", headers=h2).json() == []
    r = client.post(f"/me/reviews/{review.id}/publish", headers=h2)
    assert r.status_code == 404
