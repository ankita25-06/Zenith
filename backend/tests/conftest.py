import os
import tempfile
from types import SimpleNamespace

import pytest

_tmp = tempfile.mkdtemp()
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp}/test.db"     # must be set before the app is imported

from fastapi.testclient import TestClient    # noqa: E402
from app.db import Base, engine              # noqa: E402
from app.main import app                     # noqa: E402
from app.security import current_user        # noqa: E402

@pytest.fixture(autouse=True)
def fresh_db():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    yield

def as_user(uid: int):
    app.dependency_overrides[current_user] = lambda: SimpleNamespace(id=uid, email=f"u{uid}@x.com", name=f"U{uid}")

@pytest.fixture
def client():
    as_user(1)
    yield TestClient(app)
    app.dependency_overrides.clear()