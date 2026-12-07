import json
import logging
import threading

import firebase_admin
from firebase_admin import auth as fb_auth, credentials
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .config import settings
from .db import get_db
from .models import User

log = logging.getLogger("zenith.auth")
bearer = HTTPBearer()
_lock = threading.Lock()

def _init_firebase():
    with _lock:
        if firebase_admin._apps:
            return
        if settings.firebase_credentials_json:
            cred = credentials.Certificate(json.loads(settings.firebase_credentials_json))
        else:
            cred = credentials.Certificate(settings.firebase_credentials)
        firebase_admin.initialize_app(cred)

def admin_emails() -> set[str]:
    return {e.strip().lower() for e in settings.admin_emails.split(",") if e.strip()}

def is_admin(user) -> bool:
    """Only a *verified* email on the admin list counts, so nobody can sign up with your address."""
    return (bool(getattr(user, "email_verified", False))
            and (getattr(user, "email", "") or "").lower() in admin_emails())

def current_user(cred: HTTPAuthorizationCredentials = Depends(bearer),
                 db: Session = Depends(get_db)) -> User:
    try:
        _init_firebase()
    except Exception:
        log.exception("Firebase is not configured correctly")
        raise HTTPException(503, "The login service isn't configured on the server.")
    try:
        decoded = fb_auth.verify_id_token(cred.credentials)
    except Exception as e:
        log.warning("Firebase token rejected: %s", e)
        raise HTTPException(401, "Invalid or expired token")

    uid = decoded["uid"]
    verified = bool(decoded.get("email_verified"))
    user = db.query(User).filter_by(firebase_uid=uid).first()
    if user:
        if user.email_verified != verified:
            user.email_verified = verified
            db.commit()
        return user

    email = (decoded.get("email") or "").lower()[:255]
    name = (decoded.get("name") or email.split("@")[0] or "Student")[:100]
    user = User(firebase_uid=uid, email=email, name=name, email_verified=verified)
    db.add(user)
    try:
        db.commit()
    except IntegrityError:          # another request created this user a moment ago
        db.rollback()
        user = db.query(User).filter_by(firebase_uid=uid).first()
        if not user:
            raise
    else:
        db.refresh(user)
    return user