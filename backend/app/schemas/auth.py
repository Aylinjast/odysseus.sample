"""Pydantic request/response schemas for authentication, user profile, and preferences."""

from typing import Any

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.models.entities import DEFAULT_PREFERENCES, User


class UserPreferencesPatch(BaseModel):
    model_config = ConfigDict(extra="ignore")

    locale: str | None = None
    theme: str | None = None
    calendar: str | None = None
    time_zone: str | None = None
    last_workspace_id: str | None = None


class RegisterRequest(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    email: EmailStr
    password: str = Field(min_length=6, max_length=72)
    preferences: dict[str, Any] | None = None


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=72)


class OtpRequestPayload(BaseModel):
    phone: str = Field(min_length=5, max_length=30)


class OtpRequestResponse(BaseModel):
    sent: bool = True
    expires_in: int = 120


class OtpVerifyRequest(BaseModel):
    phone: str = Field(min_length=5, max_length=30)
    code: str = Field(min_length=4, max_length=10)
    preferences: dict[str, Any] | None = None


class ProfileUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    first_name: str | None = Field(default=None, max_length=120)
    last_name: str | None = Field(default=None, max_length=120)
    display_name: str | None = Field(default=None, max_length=160)
    phone: str | None = Field(default=None, max_length=30)
    job_title: str | None = Field(default=None, max_length=160)
    bio: str | None = None
    avatar_url: str | None = None
    onboarding_completed: bool | None = None


class UserOut(BaseModel):
    id: str
    email: str
    phone: str
    first_name: str
    last_name: str
    display_name: str
    job_title: str
    bio: str
    avatar_url: str | None
    onboarding_completed: bool
    preferences: dict[str, Any]


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


ALLOWED_PREFERENCE_KEYS = {"locale", "theme", "calendar", "time_zone", "last_workspace_id"}


def sanitize_preferences(raw: dict[str, Any] | None, existing: dict[str, Any] | None = None) -> dict[str, Any]:
    """Merges only whitelisted preference keys on top of defaults."""
    merged = dict(DEFAULT_PREFERENCES)
    if existing:
        merged.update({k: v for k, v in existing.items() if k in ALLOWED_PREFERENCE_KEYS and v is not None})
    if raw:
        merged.update({k: v for k, v in raw.items() if k in ALLOWED_PREFERENCE_KEYS and v is not None})
    return merged


def serialize_user(user: User) -> UserOut:
    """Converts a SQLAlchemy User row to a public UserOut (never exposes password_hash)."""
    return UserOut(
        id=user.id,
        email=user.email or "",
        phone=user.phone or "",
        first_name=user.first_name or "",
        last_name=user.last_name or "",
        display_name=user.display_name or "",
        job_title=user.job_title or "",
        bio=user.bio or "",
        avatar_url=user.avatar_url,
        onboarding_completed=bool(user.onboarding_completed),
        preferences=sanitize_preferences(user.preferences),
    )
