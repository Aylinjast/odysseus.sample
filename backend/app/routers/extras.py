"""Notifications, multipart image upload (avatars & org logos), and multilingual Tasky AI endpoint."""

from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, Request, Response, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import api_error
from app.core.ids import create_id
from app.core.permissions import PERSONAL_WORKSPACE_ID, require_membership
from app.core.security import get_current_user
from app.db.database import get_db
from app.models.entities import Notification, Task, User
from app.schemas.domain import AiChatRequest, serialize_notification

router = APIRouter(tags=["extras"])

UPLOAD_DIR = Path("uploads")
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
ALLOWED_CONTENT_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}
MAX_IMAGE_BYTES = 2 * 1024 * 1024  # 2 MB


@router.get("/notifications")
def list_notifications(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items = db.scalars(
        select(Notification)
        .where(Notification.user_id == current_user.id)
        .order_by(Notification.created_at.desc())
        .limit(50)
    ).all()
    return [serialize_notification(n) for n in items]


@router.post("/notifications/read-all", status_code=status.HTTP_204_NO_CONTENT)
def mark_all_notifications_read(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items = db.scalars(
        select(Notification).where(Notification.user_id == current_user.id, Notification.read.is_(False))
    ).all()
    for item in items:
        item.read = True
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/uploads/images")
async def upload_image(
    request: Request,
    file: UploadFile = File(...),
    scope: str = Form(default="avatar"),
    current_user: User = Depends(get_current_user),
):
    ext = ALLOWED_CONTENT_TYPES.get(file.content_type or "")
    if not ext:
        raise api_error(422, "invalid_image", "Only JPG, PNG, or WebP images are allowed")

    content = await file.read()
    if len(content) > MAX_IMAGE_BYTES:
        raise api_error(422, "invalid_image", "Image exceeds 2 MB limit")

    safe_scope = "logo" if scope == "logo" else "avatar"
    filename = f"{safe_scope}_{current_user.id}_{create_id('img')}{ext}"
    target = UPLOAD_DIR / filename
    target.write_bytes(content)

    base = str(request.base_url).rstrip("/")
    return {"url": f"{base}/uploads/{filename}"}


@router.post("/ai/chat")
def ai_chat(
    payload: AiChatRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Context-aware Tasky reply supporting Persian (fa), English (en), and Turkish (tr)."""
    if payload.workspace_id == PERSONAL_WORKSPACE_ID:
        tasks = db.scalars(
            select(Task).where(
                Task.workspace_id == PERSONAL_WORKSPACE_ID,
                Task.created_by == current_user.id,
            )
        ).all()
    else:
        require_membership(db, payload.workspace_id, current_user.id)
        tasks = db.scalars(select(Task).where(Task.workspace_id == payload.workspace_id)).all()

    total = len(tasks)
    open_tasks = [t for t in tasks if t.status != "done"]
    done_count = total - len(open_tasks)
    locale = (payload.locale or "fa").strip().lower().split("-")[0]

    if locale == "en":
        if total == 0:
            reply = (
                "You don't have any tasks in this workspace yet. "
                "Add your first task from the Dashboard or Calendar and I'll help you prioritize it."
            )
        else:
            preview = ", ".join(t.title for t in open_tasks[:3]) or "none"
            reply = (
                f"Workspace summary: {total} total tasks ({len(open_tasks)} open, {done_count} completed). "
                f"Top open tasks: {preview}."
            )
    elif locale == "tr":
        if total == 0:
            reply = (
                "Bu çalışma alanında henüz hiç göreviniz yok. "
                "Panelden veya Takvimden ilk görevinizi ekleyin, önceliklendirmenize yardımcı olayım."
            )
        else:
            preview = ", ".join(t.title for t in open_tasks[:3]) or "yok"
            reply = (
                f"Çalışma alanı özeti: toplam {total} görev ({len(open_tasks)} açık, {done_count} tamamlandı). "
                f"Öne çıkan açık görevler: {preview}."
            )
    else:
        top_titles = "، ".join(t.title for t in open_tasks[:3])
        if total == 0:
            reply = (
                "در حال حاضر هیچ تسکی در این فضای کاری ثبت نشده است. "
                "از داشبورد یا تقویم اولین تسک را اضافه کن تا در برنامه‌ریزی و اولویت‌بندی کمکت کنم."
            )
        else:
            reply = (
                f"وضعیت فعلی فضای کاری: {total} تسک کل ({len(open_tasks)} باز و {done_count} انجام‌شده). "
                f"مهم‌ترین کارهای باز: {top_titles or 'نداری'}."
            )

    return {
        "id": create_id("msg"),
        "role": "assistant",
        "content": reply,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
