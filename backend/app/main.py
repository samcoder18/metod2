from fastapi import FastAPI

app = FastAPI(title="Booking Platform API")


@app.get("/health")
def health():
    return {"status": "ok"}
