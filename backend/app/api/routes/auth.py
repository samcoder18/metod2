from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException
from jose import JWTError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.core.security import (
    hash_password, verify_password, create_token, decode_token,
)
from app.db import get_db
from app.models import Master
from app.schemas.auth import RegisterIn, LoginIn, RefreshIn, TokenPair

router = APIRouter(prefix="/auth")


def make_token_pair(master_id: int) -> TokenPair:
    return TokenPair(
        access_token=create_token(
            master_id, "access", timedelta(minutes=settings.access_token_expire_minutes)
        ),
        refresh_token=create_token(
            master_id, "refresh", timedelta(days=settings.refresh_token_expire_days)
        ),
    )


@router.post("/register", response_model=TokenPair, status_code=201)
def register(data: RegisterIn, db: Session = Depends(get_db)):
    if db.scalar(select(Master.id).where(Master.email == data.email)):
        raise HTTPException(409, "email_taken")
    master = Master(email=data.email, password_hash=hash_password(data.password))
    db.add(master)
    db.commit()
    db.refresh(master)
    return make_token_pair(master.id)


@router.post("/login", response_model=TokenPair)
def login(data: LoginIn, db: Session = Depends(get_db)):
    master = db.scalar(select(Master).where(Master.email == data.email))
    if master is None or not verify_password(data.password, master.password_hash):
        raise HTTPException(401, "invalid_credentials")
    return make_token_pair(master.id)


@router.post("/refresh", response_model=TokenPair)
def refresh(data: RefreshIn, db: Session = Depends(get_db)):
    try:
        payload = decode_token(data.refresh_token)
    except JWTError:
        raise HTTPException(401, "invalid_token")
    if payload.get("kind") != "refresh":
        raise HTTPException(401, "invalid_token")
    master = db.get(Master, int(payload["sub"]))
    if master is None:
        raise HTTPException(401, "invalid_token")
    return make_token_pair(master.id)
