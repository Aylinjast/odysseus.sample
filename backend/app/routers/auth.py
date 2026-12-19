"""Authentication router: Email+Password, Iranian Mobile+OTP, JWT session, and Logout."""

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.errors import api_error
from app.core.ids import create_id
from app.core.phone import is_valid_iran_mobile, normalize_digits, normalize_iran_mobile
from app.core.security import create_access_token, get_current_user, hash_password, verify_password
from app.db.database import get_db
from app.models.entities import User
from app.schemas.auth import (
    AuthResponse,
    LoginRequest,
    OtpRequestPayload,
    OtpRequestResponse,
    OtpVerifyRequest,
    RegisterRequest,
    UserOut,
    sanitize_preferences,
    serialize_user,
)

router = APIRouter(prefix="/auth", tags=["auth"])

# In-memory OTP store for development (phone -> (code, expires_at)).
# Replace with Redis + an SMS provider (e.g. Kavenegar / Melipayamak) in production.
_OTP_STORE: dict[str, tuple[str, datetime]] = {}
OTP_TTL_SECONDS = 120


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    normalized_email = payload.email.strip().lower()
    existing = db.scalar(select(User).where(User.email == normalized_email))
    if existing:
        raise api_error(409, "email_taken", "Email is already registered")

    full_name = payload.name.strip()
    parts = full_name.split()
    first_name = parts[0] if parts else ""
    last_name = " ".join(parts[1:]) if len(parts) > 1 else ""

    user = User(
        id=create_id("usr"),
        email=normalized_email,
        phone=None,  # Keep NULL (not "") so UNIQUE constraint allows multiple email-only users
        password_hash=hash_password(payload.password),
        first_name=first_name,
        last_name=last_name,
        display_name=full_name,
        onboarding_completed=False,
        preferences=sanitize_preferences(payload.preferences),
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise api_error(409, "email_taken", "Email is already registered")
    db.refresh(user)

    return AuthResponse(access_token=create_access_token(user.id), user=serialize_user(user))


@router.post("/login", response_model=AuthResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    normalized_email = payload.email.strip().lower()
    user = db.scalar(select(User).where(User.email == normalized_email))
    if not user or not user.password_hash or not verify_password(payload.password, user.password_hash):
        raise api_error(401, "invalid_credentials", "Incorrect email or password")

    return AuthResponse(access_token=create_access_token(user.id), user=serialize_user(user))


@router.post("/otp/request", response_model=OtpRequestResponse)
def request_otp(payload: OtpRequestPayload):
    normalized_phone = normalize_iran_mobile(payload.phone)
    if not is_valid_iran_mobile(normalized_phone):
        raise api_error(422, "invalid_phone", "Invalid Iranian mobile number")

    expires_at = datetime.now(timezone.utc) + timedelta(seconds=OTP_TTL_SECONDS)
    _OTP_STORE[normalized_phone] = (settings.demo_otp_code, expires_at)
    return OtpRequestResponse(sent=True, expires_in=OTP_TTL_SECONDS)


@router.post("/otp/verify", response_model=AuthResponse)
def verify_otp(payload: OtpVerifyRequest, db: Session = Depends(get_db)):
    normalized_phone = normalize_iran_mobile(payload.phone)
    if not is_valid_iran_mobile(normalized_phone):
        raise api_error(422, "invalid_phone", "Invalid Iranian mobile number")

    entered_code = normalize_digits(payload.code).strip()
    record = _OTP_STORE.get(normalized_phone)
    now = datetime.now(timezone.utc)

    is_valid_stored = record is not None and record[0] == entered_code and record[1] >= now
    is_demo_match = entered_code == settings.demo_otp_code

    if not (is_valid_stored or is_demo_match):
        raise api_error(401, "invalid_otp", "Invalid or expired verification code")

    _OTP_STORE.pop(normalized_phone, None)

    user = db.scalar(select(User).where(User.phone == normalized_phone))
    if not user:
        user = User(
            id=create_id("usr"),
            email=None,  # Keep NULL so UNIQUE constraint allows multiple phone-only users
            phone=normalized_phone,
            password_hash="",
            onboarding_completed=False,
            preferences=sanitize_preferences(payload.preferences),
        )
        db.add(user)
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            user = db.scalar(select(User).where(User.phone == normalized_phone))
            if not user:
                raise api_error(409, "phone_taken", "This phone number is already in use")
        else:
            db.refresh(user)

    return AuthResponse(access_token=create_access_token(user.id), user=serialize_user(user))


@router.get("/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)):
    return serialize_user(current_user)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout():
    # Stateless JWT logout: the client clears its token; a token blocklist can be added later.
    return Response(status_code=status.HTTP_204_NO_CONTENT)
