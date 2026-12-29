from __future__ import annotations

import hmac

from fastapi import HTTPException, Request

from app.config import settings


def extract_request_api_key(request: Request) -> str | None:
    auth = request.headers.get("authorization", "")
    if auth.lower().startswith("bearer "):
        token = auth[7:].strip()
        if token:
            return token
    header_key = request.headers.get("x-api-key", "").strip()
    if header_key:
        return header_key
    cookie_key = request.cookies.get("X-API-KEY", "").strip()
    return cookie_key or None


def require_api_key_if_configured(request: Request) -> None:
    expected = settings.app_api_key()
    if not expected:
        return
    provided = extract_request_api_key(request)
    if not provided or not hmac.compare_digest(expected, provided):
        raise HTTPException(
            status_code=401,
            detail=(
                "Missing or invalid API key. Pass it via Authorization: Bearer, "
                "X-API-Key header, or X-API-KEY cookie."
            ),
        )
