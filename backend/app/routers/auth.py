from fastapi import APIRouter, Depends

from ..models import User
from ..security import current_user, is_admin

router = APIRouter(prefix="/api/auth", tags=["auth"])

@router.get("/me")
def me(user: User = Depends(current_user)):
    return {"id": user.id, "name": user.name, "email": user.email, "is_admin": is_admin(user)}