from datetime import timedelta
import io
import time
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from PIL import Image
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_master
from app.config import settings
from app.core.security import create_token
from app.db import get_db
from app.models import Booking, Master, Service, TimeOff, WorkingHours
from app.schemas.master import ProfileIn, ProfileOut
from app.schemas.schedule import TimeOffIn, TimeOffOut, WorkingHoursIn, WorkingHoursOut
from app.schemas.service import ServiceIn, ServicePatch, ServiceOut

router = APIRouter()

# Слуги, занятые роутами платформы (/public/booking/{token}), маршрутами фронтенда
# (app, login, onboarding, privacy) и префиксами API (me, auth, public)
RESERVED_SLUGS = frozenset({"booking", "app", "login", "onboarding", "privacy", "me", "auth", "public"})


@router.get("/me", response_model=ProfileOut)
def read_me(master: Master = Depends(get_current_master)):
    return master


@router.get("/me/telegram-link")
def telegram_link(master: Master = Depends(get_current_master)):
    token = create_token(master.id, "bot_link", timedelta(days=7))
    return {"url": f"https://t.me/{settings.telegram_bot_username}?start=m_{token}"}


# Поля профиля, которые можно очистить явным null в PATCH /me/profile
CLEARABLE_PROFILE_FIELDS = {"bio", "city", "experience_years"}


@router.patch("/me/profile", response_model=ProfileOut)
def update_profile(
    data: ProfileIn,
    master: Master = Depends(get_current_master),
    db: Session = Depends(get_db),
):
    values = data.model_dump(exclude_unset=True)
    new_slug = values.get("slug")
    if new_slug and new_slug != master.slug:
        if new_slug in RESERVED_SLUGS:
            raise HTTPException(422, "slug_reserved")
        taken = db.scalar(
            select(Master.id).where(Master.slug == new_slug, Master.id != master.id)
        )
        if taken:
            raise HTTPException(409, "slug_taken")
    for field, value in values.items():
        if value is None and field not in CLEARABLE_PROFILE_FIELDS:
            continue  # null = не менять, кроме очищаемых полей
        setattr(master, field, value)
    db.commit()
    db.refresh(master)
    return master


ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}
MAX_IMAGE_BYTES = 5 * 1024 * 1024


@router.post("/me/profile/photo", response_model=ProfileOut)
def upload_photo(
    file: UploadFile = File(...),
    master: Master = Depends(get_current_master),
    db: Session = Depends(get_db),
):
    if file.content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(422, "invalid_image")
    data = file.file.read()
    if len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(422, "image_too_large")
    try:
        img = Image.open(io.BytesIO(data))
        img.load()
    except Exception:
        raise HTTPException(422, "invalid_image")
    img.thumbnail((512, 512))
    out_dir = Path(settings.uploads_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / f"m{master.id}.webp"
    img.convert("RGB").save(out_path, "WEBP", quality=85)
    master.photo_url = f"/uploads/m{master.id}.webp?v={int(time.time())}"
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


# Поля услуги, которые можно очистить явным null в PATCH /me/services/{id}
CLEARABLE_SERVICE_FIELDS = {"description"}


@router.patch("/me/services/{service_id}", response_model=ServiceOut)
def update_service(
    service_id: int,
    data: ServicePatch,
    master: Master = Depends(get_current_master),
    db: Session = Depends(get_db),
):
    svc = get_owned_service(db, master.id, service_id)
    for field, value in data.model_dump(exclude_unset=True).items():
        if value is None and field not in CLEARABLE_SERVICE_FIELDS:
            continue  # null = не менять, кроме очищаемых полей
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


@router.put("/me/schedule", response_model=list[WorkingHoursOut])
def put_schedule(
    items: list[WorkingHoursIn],
    master: Master = Depends(get_current_master),
    db: Session = Depends(get_db),
):
    db.execute(delete(WorkingHours).where(WorkingHours.master_id == master.id))
    db.add_all([WorkingHours(master_id=master.id, **i.model_dump()) for i in items])
    db.commit()
    return db.scalars(
        select(WorkingHours).where(WorkingHours.master_id == master.id).order_by(WorkingHours.id)
    ).all()


@router.get("/me/schedule", response_model=list[WorkingHoursOut])
def get_schedule(master: Master = Depends(get_current_master), db: Session = Depends(get_db)):
    return db.scalars(
        select(WorkingHours).where(WorkingHours.master_id == master.id).order_by(WorkingHours.id)
    ).all()


@router.get("/me/time-off", response_model=list[TimeOffOut])
def list_time_off(master: Master = Depends(get_current_master), db: Session = Depends(get_db)):
    return db.scalars(
        select(TimeOff).where(TimeOff.master_id == master.id).order_by(TimeOff.date)
    ).all()


@router.post("/me/time-off", response_model=TimeOffOut, status_code=201)
def create_time_off(
    data: TimeOffIn,
    master: Master = Depends(get_current_master),
    db: Session = Depends(get_db),
):
    off = TimeOff(master_id=master.id, **data.model_dump())
    db.add(off)
    db.commit()
    db.refresh(off)
    return off


@router.delete("/me/time-off/{off_id}", status_code=204)
def delete_time_off(
    off_id: int,
    master: Master = Depends(get_current_master),
    db: Session = Depends(get_db),
):
    off = db.get(TimeOff, off_id)
    if off is None or off.master_id != master.id:
        raise HTTPException(404, "time_off_not_found")
    db.delete(off)
    db.commit()
