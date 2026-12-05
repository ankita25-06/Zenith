import json
import firebase_admin
from firebase_admin import auth as fb_auth, credentials
from fastapi import Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from .config import settings
from .db import get_db
from .models import User
import logging
log = logging.getLogger("uvicorn.error")

if not firebase_admin._apps:
    if settings.firebase_credentials_json:
        cred = credentials.Certificate(json.loads(settings.firebase_credentials_json))
    else:
        cred = credentials.Certificate(settings.firebase_credentials)
    firebase_admin.initialize_app(cred)

bearer = HTTPBearer()

def current_user(cred: HTTPAuthorizationCredentials = Depends(bearer),
                 db: Session = Depends(get_db)) -> User:
    try:
        decoded = fb_auth.verify_id_token(cred.credentials)
    except Exception as e:
        log.warning("Firebase token rejected: %s", e)
        raise HTTPException(401, "Invalid or expired token")
    uid = decoded["uid"]
    user = db.query(User).filter_by(firebase_uid=uid).first()
    if not user:
        email = (decoded.get("email") or "").lower()[:255]
        name = (decoded.get("name") or email.split("@")[0] or "Student")[:100]
        user = User(firebase_uid=uid, email=email, name=name)
        db.add(user); db.commit(); db.refresh(user)
    return user