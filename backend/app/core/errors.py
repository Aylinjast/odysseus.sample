"""Standardized API error helper matching frontend services/apiClient.js."""

from fastapi import HTTPException


def api_error(status_code: int, code: str, message: str) -> HTTPException:
    """Raises an HTTPException whose `detail` maps directly to frontend ApiError(code, message)."""
    return HTTPException(
        status_code=status_code,
        detail={"code": code, "message": message},
    )
