import logging
import time
import uuid
from contextlib import asynccontextmanager
from pathlib import Path

from alembic import command
from alembic.config import Config
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text

from .config import settings
from .db import engine
from .routers import analytics, auth, chapters, chat, study, subjects, tests
from .routers import admin, analytics, auth, chapters, chat, reports, study, subjects, tests
...
for r in (auth, study, subjects, chapters, analytics, reports, admin, chat, tests):
    app.include_router(r.router)
    
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("zenith.http")
BACKEND_DIR = Path(__file__).resolve().parent.parent

def run_migrations():
    cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    command.upgrade(cfg, "head")

@asynccontextmanager
async def lifespan(app: FastAPI):
    run_migrations()
    yield

app = FastAPI(title="Zenith API", lifespan=lifespan)

@app.middleware("http")
async def access_log(request, call_next):
    rid = request.headers.get("x-request-id") or uuid.uuid4().hex[:12]
    start = time.perf_counter()
    try:
        response = await call_next(request)
    except Exception:
        log.exception("rid=%s %s %s crashed", rid, request.method, request.url.path)
        response = JSONResponse({"detail": "Something went wrong on the server. Please try again."},
                                status_code=500)
    ms = (time.perf_counter() - start) * 1000
    response.headers["X-Request-ID"] = rid
    log.info("rid=%s %s %s -> %s in %.0f ms", rid, request.method, request.url.path,
             response.status_code, ms)
    return response

# added AFTER the middleware above, so CORS wraps it and error responses still get CORS headers
origins = [o.strip() for o in settings.frontend_origin.split(",") if o.strip()]
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["*"], allow_headers=["*"])

for r in (auth, study, subjects, chapters, analytics, chat, tests):
    app.include_router(r.router)

@app.get("/")
def root():
    return {"status": "Zenith API is running", "docs": "/docs"}

@app.get("/health")
def health():
    with engine.connect() as conn:
        conn.execute(text("SELECT 1"))
    return {"status": "ok"}