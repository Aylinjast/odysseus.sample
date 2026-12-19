"""Current user profile and preference management endpoints."""

import re

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import api_error
from app.core.phone import normalize_iran_mobile
from app.core.security import get_current_user
from app.db.database import get_db
from app.models.entities import User
from app.schemas.auth import (
    ProfileUpdateRequest,
    UserOut,
    UserPreferencesPatch,
    sanitize_preferences,
    serialize_user,
)

router = APIRouter(prefix="/users", tags=["users"])

_EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


class ProfileWithEmailUpdateRequest(ProfileUpdateRequest):
    """Extends ProfileUpdateRequest so users can add or update their unique email address."""

    email: str | None = None


@router.patch("/me", response_model=UserOut)
def update_my_profile(
    payload: ProfileWithEmailUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    updates = payload.model_dump(exclude_unset=True)

    if "phone" in updates:
        raw_phone = (updates["phone"] or "").strip()
        if not raw_phone:
            updates["phone"] = None
        else:
            normalized = normalize_iran_mobile(raw_phone) or raw_phone
            conflict = db.scalar(
                select(User).where(User.phone == normalized, User.id != current_user.id)
            )
            if conflict:
                raise api_error(409, "phone_taken", "This phone number is already in use")
            updates["phone"] = normalized

    if "email" in updates:
        raw_email = (updates["email"] or "").strip().lower()
        if not raw_email:
            effective_phone = updates["phone"] if "phone" in updates else current_user.phone
            if not effective_phone:
                raise api_error(
                    422,
                    "invalid_email",
                    "Email cannot be removed unless a phone number is linked",
                )
            updates["email"] = None
        else:
            if not _EMAIL_RE.match(raw_email):
                raise api_error(422, "invalid_email", "Invalid email address")
            conflict = db.scalar(
                select(User).where(User.email == raw_email, User.id != current_user.id)
            )
            if conflict:
                raise api_error(409, "email_taken", "This email is already registered")
            updates["email"] = raw_email

    for field, value in updates.items():
        if isinstance(value, str) and field != "avatar_url":
            value = value.strip()
        setattr(current_user, field, value)

    db.add(current_user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise api_error(409, "email_taken", "Email or phone number is already in use")
    db.refresh(current_user)
    return serialize_user(current_user)


@router.patch("/me/preferences", response_model=UserOut)
def update_my_preferences(
    payload: UserPreferencesPatch,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    patch = payload.model_dump(exclude_unset=True)
    # Assign a NEW dict so SQLAlchemy reliably detects JSON column mutation.
    current_user.preferences = sanitize_preferences(patch, existing=current_user.preferences)
    db.add(current_user)
    db.commit()
    db.refresh(current_user)
    return serialize_user(current_user)
