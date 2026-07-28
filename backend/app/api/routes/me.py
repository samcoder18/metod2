from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_master
from app.db import get_db
from app.models import Booking, Master, Service
from app.schemas.master import ProfileIn, ProfileOut
from app.schemas.service import ServiceIn, ServicePatch, ServiceOut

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


def get_owned_service(db: Session, master_id: int, service_id: int) -> Service:
    svc = db.get(Service, service_id)
    if svc is None or svc.master_id != master_id:
        raise HTTPException(404, "service_not_found")
    return svc


@router.get("/me/services", response_model=list[ServiceOut])
def list_services(master: Master = Depends(get_current_master), db: Session = Depends(get_db)):
    return db.scalars(
        select(Service).where(Service.master_id == master.id).order_by(Service.id)
    ).all()


@router.post("/me/services", response_model=ServiceOut, status_code=201)
def create_service(
    data: ServiceIn,
    master: Master = Depends(get_current_master),
    db: Session = Depends(get_db),
):
    svc = Service(master_id=master.id, **data.model_dump())
    db.add(svc)
    db.commit()
    db.refresh(svc)
    return svc


@router.get("/me/services/{service_id}", response_model=ServiceOut)
def get_service(
    service_id: int,
    master: Master = Depends(get_current_master),
    db: Session = Depends(get_db),
):
    return get_owned_service(db, master.id, service_id)


@router.patch("/me/services/{service_id}", response_model=ServiceOut)
def update_service(
    service_id: int,
    data: ServicePatch,
    master: Master = Depends(get_current_master),
    db: Session = Depends(get_db),
):
    svc = get_owned_service(db, master.id, service_id)
    for field, value in data.model_dump(exclude_unset=True).items():
        if value is None:
            continue
        setattr(svc, field, value)
    db.commit()
    db.refresh(svc)
    return svc


@router.delete("/me/services/{service_id}", status_code=204)
def delete_service(
    service_id: int,
    master: Master = Depends(get_current_master),
    db: Session = Depends(get_db),
):
    svc = get_owned_service(db, master.id, service_id)
    has_bookings = db.scalar(
        select(Booking.id).where(Booking.service_id == svc.id).limit(1)
    )
    if has_bookings:
        raise HTTPException(409, "service_has_bookings")
    db.delete(svc)
    db.commit()
