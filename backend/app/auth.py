import hmac

from fastapi import Header, HTTPException, status

from .config import get_settings


def require_auth(authorization: str | None = Header(default=None)) -> None:
    """MVP auth: one shared password sent as `Authorization: Bearer <password>`.
    Disabled when APP_PASSWORD is empty."""
    expected = get_settings().app_password
    if not expected:
        return
    token = ""
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization[7:]
    if not hmac.compare_digest(token.encode(), expected.encode()):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "需要登入")
