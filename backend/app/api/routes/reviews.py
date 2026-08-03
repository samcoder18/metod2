from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_master
from app.db import get_db
from app.models import Master, Review
from app.schemas.review import ReviewFormOut, ReviewIn, ReviewOut

router = APIRouter()


# --- публичная форма ---

@router.get("/public/review/{token}", response_model=ReviewFormOut)
def read_review_form(token: str, db: Session = Depends(get_db)):
    review = db.scalar(select(Review).where(Review.token == token))
    if review is None:
        raise HTTPException(404, "review_not_found")
    master = db.get(Master, review.master_id)
    return ReviewFormOut(
        master_name=master.practice_name or "Мастер",
        already_submitted=review.submitted_at is not None,
    )


@router.post("/public/review/{token}", response_model=ReviewOut)
def submit_review(token: str, data: ReviewIn, db: Session = Depends(get_db)):
    review = db.scalar(select(Review).where(Review.token == token))
    if review is None:
        raise HTTPException(404, "review_not_found")
    if review.submitted_at is not None:
        raise HTTPException(409, "review_already_submitted")
    review.rating = data.rating
    review.text = data.text
    review.submitted_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(review)
    return review


# --- модерация мастером ---

def _owned_review(db: Session, master_id: int, review_id: int) -> Review:
    review = db.get(Review, review_id)
    if review is None or review.master_id != master_id:
        raise HTTPException(404, "review_not_found")
    return review


@router.get("/me/reviews", response_model=list[ReviewOut])
def list_reviews(
    master: Master = Depends(get_current_master),
    db: Session = Depends(get_db),
):
    reviews = db.scalars(
        select(Review)
        .where(Review.master_id == master.id, Review.submitted_at.is_not(None))
        .order_by(Review.submitted_at.desc())
    ).all()
    return reviews


@router.post("/me/reviews/{review_id}/publish", response_model=ReviewOut)
def publish_review(
    review_id: int,
    master: Master = Depends(get_current_master),
    db: Session = Depends(get_db),
):
    review = _owned_review(db, master.id, review_id)
    review.status = "published"
    db.commit()
    db.refresh(review)
    return review


@router.post("/me/reviews/{review_id}/hide", response_model=ReviewOut)
def hide_review(
    review_id: int,
    master: Master = Depends(get_current_master),
    db: Session = Depends(get_db),
):
    review = _owned_review(db, master.id, review_id)
    review.status = "hidden"
    db.commit()
    db.refresh(review)
    return review
