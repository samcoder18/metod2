from fastapi import FastAPI

from app.api.routes import auth

app = FastAPI(title="Booking Platform API")


@app.get("/health")
def health():
    return {"status": "ok"}


app.include_router(auth.router)
