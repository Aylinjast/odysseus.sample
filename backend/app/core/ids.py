"""Short prefixed unique ID generators matching the frontend contract (usr_, org_, task_, ...)."""

import secrets
import uuid

INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def create_id(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:16]}"


def generate_invite_code() -> str:
    suffix = "".join(secrets.choice(INVITE_ALPHABET) for _ in range(4))
    return f"ODY-{suffix}"
