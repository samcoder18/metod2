from fastapi import FastAPI

from app.api.routes import auth, bookings, clients, me, public

app = FastAPI(title="Booking Platform API")


@app.get("/health")
def health():
    return {"status": "ok"}


app.include_router(auth.router)
app.include_router(me.router)
app.include_router(public.router)
app.include_router(bookings.router)
app.include_router(clients.router)
