from fastapi import Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from jose import JWTError
from sqlalchemy.orm import Session

from app.core.security import decode_token
from app.db import get_db
from app.models import Master

bearer = HTTPBearer(auto_error=False)


def get_current_master(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> Master:
    if creds is None:
        raise HTTPException(401, "not_authenticated")
    try:
        payload = decode_token(creds.credentials)
    except JWTError:
        raise HTTPException(401, "invalid_token")
    if payload.get("kind") != "access":
        raise HTTPException(401, "invalid_token")
    master = db.get(Master, int(payload["sub"]))
    if master is None:
        raise HTTPException(401, "invalid_token")
    return master
