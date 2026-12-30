from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .auth import require_auth
from .config import get_settings
from .db import create_all, get_db
from .profiles import bootstrap
from .routers import models, products, scripts, settings


@asynccontextmanager
async def lifespan(app: FastAPI):
    # MVP: create tables on startup. Switch to Alembic migrations before production changes.
    create_all()
    gen = get_db()
    try:
        bootstrap(next(gen))  # first-run model profiles from .env
    finally:
        gen.close()
    yield


app = FastAPI(title="Shuāng Script Studio", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in get_settings().cors_origins.split(",") if o.strip()],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health():
    return {"ok": True}


@app.get("/api/auth/check", dependencies=[Depends(require_auth)])
def auth_check():
    return {"ok": True}


for r in (products.router, settings.router, scripts.router, models.router):
    app.include_router(r, dependencies=[Depends(require_auth)])
