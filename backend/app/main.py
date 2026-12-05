from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .config import settings
from .db import Base, engine
from .routers import auth, study, subjects, chat
from .routers import auth, study, subjects, chat, tests

Base.metadata.create_all(engine)

app = FastAPI(title="Zenith API")

origins = [o.strip() for o in settings.frontend_origin.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(study.router)
app.include_router(subjects.router)
app.include_router(chat.router)
app.include_router(tests.router)


@app.get("/")
def root():
    return {"status": "Zenith API is running", "docs": "/docs"}