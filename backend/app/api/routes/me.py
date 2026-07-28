from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_master
from app.db import get_db
from app.models import Master
from app.schemas.master import ProfileIn, ProfileOut

router = APIRouter()


@router.get("/me", response_model=ProfileOut)
def read_me(master: Master = Depends(get_current_master)):
    return master


@router.patch("/me/profile", response_model=ProfileOut)
def update_profile(
    data: ProfileIn,
    master: Master = Depends(get_current_master),
    db: Session = Depends(get_db),
):
    values = data.model_dump(exclude_unset=True)
    new_slug = values.get("slug")
    if new_slug and new_slug != master.slug:
        taken = db.scalar(
            select(Master.id).where(Master.slug == new_slug, Master.id != master.id)
        )
        if taken:
            raise HTTPException(409, "slug_taken")
    for field, value in values.items():
        setattr(master, field, value)
    db.commit()
    db.refresh(master)
    return master
