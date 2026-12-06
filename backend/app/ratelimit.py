import time
from collections import defaultdict, deque

from fastapi import Depends, HTTPException

from .security import current_user

_hits: dict = defaultdict(deque)

def rate_limit(name: str, limit: int, per_seconds: int):
    """Allow `limit` calls per `per_seconds` for each user."""
    def dependency(user=Depends(current_user)):
        now = time.monotonic()
        q = _hits[(name, user.id)]
        while q and now - q[0] > per_seconds:
            q.popleft()
        if len(q) >= limit:
            wait = int(per_seconds - (now - q[0])) + 1
            raise HTTPException(429, f"You're going a bit fast. Try again in {wait} seconds.")
        q.append(now)
    return dependency