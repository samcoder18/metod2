from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_master
from app.core.encryption import decrypt_text, encrypt_text
from app.core.slots import as_utc
from app.db import get_db
from app.models import Booking, Client, ClientNote, Master, Service
from app.schemas.client import (
    BookingHistoryOut, ClientDetailOut, ClientListOut, NoteIn, NoteOut,
)

router = APIRouter(prefix="/me/clients")


def get_owned_client(db: Session, master_id: int, client_id: int) -> Client:
    client = db.get(Client, client_id)
    if client is None or client.master_id != master_id:
        raise HTTPException(404, "client_not_found")
    return client


def note_out(note: ClientNote) -> NoteOut:
    return NoteOut(
        id=note.id,
        text=decrypt_text(note.text_encrypted),
        flags=note.flags,
        booking_id=note.booking_id,
        created_at=as_utc(note.created_at),
    )


@router.get("", response_model=list[ClientListOut])
def list_clients(
    query: str | None = None,
    master: Master = Depends(get_current_master),
    db: Session = Depends(get_db),
):
    q = select(Client).where(Client.master_id == master.id)
    if query:
        q = q.where(or_(Client.name.ilike(f"%{query}%"), Client.phone.ilike(f"%{query}%")))
    clients = db.scalars(q.order_by(Client.name)).all()
    result = []
    for c in clients:
        done = db.scalars(
            select(Booking).where(
                Booking.client_id == c.id, Booking.status == "done"
            ).order_by(Booking.starts_at.desc())
        ).all()
        result.append(ClientListOut(
            id=c.id,
            name=c.name,
            phone=c.phone,
            telegram_connected=c.telegram_id is not None,
            visits=len(done),
            last_visit=as_utc(done[0].starts_at) if done else None,
        ))
    return result


@router.get("/{client_id}", response_model=ClientDetailOut)
def client_detail(
    client_id: int,
    master: Master = Depends(get_current_master),
    db: Session = Depends(get_db),
):
    client = get_owned_client(db, master.id, client_id)
    bookings = db.scalars(
        select(Booking).where(Booking.client_id == client.id).order_by(Booking.starts_at.desc())
    ).all()
    history = [
        BookingHistoryOut(
            id=b.id,
            starts_at=as_utc(b.starts_at),
            status=b.status,
            service_name=db.get(Service, b.service_id).name,
        )
        for b in bookings
    ]
    notes = db.scalars(
        select(ClientNote).where(ClientNote.client_id == client.id)
        .order_by(ClientNote.created_at.desc())
    ).all()
    return ClientDetailOut(
        id=client.id,
        name=client.name,
        phone=client.phone,
        telegram_connected=client.telegram_id is not None,
        history=history,
        notes=[note_out(n) for n in notes],
    )


@router.post("/{client_id}/notes", response_model=NoteOut, status_code=201)
def create_note(
    client_id: int,
    data: NoteIn,
    master: Master = Depends(get_current_master),
    db: Session = Depends(get_db),
):
    client = get_owned_client(db, master.id, client_id)
    note = ClientNote(
        master_id=master.id,
        client_id=client.id,
        booking_id=data.booking_id,
        text_encrypted=encrypt_text(data.text),
        flags=data.flags,
    )
    db.add(note)
    db.commit()
    db.refresh(note)
    return note_out(note)
