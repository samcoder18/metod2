from fastapi import APIRouter, Depends

from app.api.deps import get_current_master
from app.models import Master
from app.schemas.master import ProfileOut

router = APIRouter()


@router.get("/me", response_model=ProfileOut)
def read_me(master: Master = Depends(get_current_master)):
    return master
