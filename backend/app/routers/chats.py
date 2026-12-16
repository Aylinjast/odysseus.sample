"""Workspace and organization team chat channels and messages."""

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import api_error
from app.core.ids import create_id
from app.core.permissions import (
    PERSONAL_WORKSPACE_ID,
    P_DISCUSSION_POST,
    P_TEAM_EDIT,
    require_membership,
    require_org_permission,
)
from app.core.security import get_current_user
from app.db.database import get_db
from app.models.entities import ChatChannel, ChatMessage, User
from app.schemas.domain import (
    ChatChannelCreateRequest,
    ChatMessageCreateRequest,
    serialize_chat_channel,
    serialize_chat_message,
)

router = APIRouter(prefix="/chats", tags=["chats"])


def _assert_channel_access(db: Session, channel: ChatChannel, user_id: str, *, require_manage: bool = False):
    """Checks personal ownership or organization membership/RBAC on a chat channel."""
    if channel.workspace_id == PERSONAL_WORKSPACE_ID:
        if channel.created_by != user_id:
            raise api_error(403, "forbidden", "Not your personal channel")
        return

    if require_manage:
        require_org_permission(db, channel.workspace_id, user_id, P_TEAM_EDIT)
    else:
        require_membership(db, channel.workspace_id, user_id)


@router.get("/channels")
def list_channels(
    workspace_id: str = Query(default=PERSONAL_WORKSPACE_ID),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Lists chat channels in the active workspace, ensuring a default General channel exists."""
    if workspace_id == PERSONAL_WORKSPACE_ID:
        stmt = select(ChatChannel).where(
            ChatChannel.workspace_id == PERSONAL_WORKSPACE_ID,
            ChatChannel.created_by == current_user.id,
        )
    else:
        require_membership(db, workspace_id, current_user.id)
        stmt = select(ChatChannel).where(ChatChannel.workspace_id == workspace_id)

    channels = db.scalars(stmt.order_by(ChatChannel.is_default.desc(), ChatChannel.created_at.asc())).all()

    if not channels:
        default_name = "یادداشت‌های شخصی" if workspace_id == PERSONAL_WORKSPACE_ID else "عمومی"
        default_desc = (
            "فضای ثبت یادداشت‌ها و گفتگوهای سریع شخصی"
            if workspace_id == PERSONAL_WORKSPACE_ID
            else "کانال گفتگوی عمومی اعضای سازمان"
        )
        default_channel = ChatChannel(
            id=create_id("chn"),
            workspace_id=workspace_id,
            created_by=current_user.id,
            name=default_name,
            description=default_desc,
            is_default=True,
        )
        db.add(default_channel)
        db.commit()
        db.refresh(default_channel)
        channels = [default_channel]

    channel_ids = [c.id for c in channels]
    counts_rows = db.execute(
        select(ChatMessage.channel_id, func.count(ChatMessage.id))
        .where(ChatMessage.channel_id.in_(channel_ids))
        .group_by(ChatMessage.channel_id)
    ).all()
    count_map = {cid: int(cnt) for cid, cnt in counts_rows}

    return [serialize_chat_channel(c, message_count=count_map.get(c.id, 0)) for c in channels]


@router.post("/channels", status_code=status.HTTP_201_CREATED)
def create_channel(
    payload: ChatChannelCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.workspace_id != PERSONAL_WORKSPACE_ID:
        require_org_permission(db, payload.workspace_id, current_user.id, P_DISCUSSION_POST)

    channel = ChatChannel(
        id=create_id("chn"),
        workspace_id=payload.workspace_id,
        created_by=current_user.id,
        name=payload.name.strip(),
        description=payload.description.strip(),
        team_id=payload.team_id or None,
        is_default=False,
    )
    db.add(channel)
    db.commit()
    db.refresh(channel)
    return serialize_chat_channel(channel, message_count=0)


@router.delete("/channels/{channel_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_channel(
    channel_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    channel = db.get(ChatChannel, channel_id)
    if not channel:
        raise api_error(404, "not_found", "Channel not found")
    if channel.is_default:
        raise api_error(400, "cannot_delete_default", "Default channel cannot be deleted")

    is_creator = channel.created_by == current_user.id
    _assert_channel_access(db, channel, current_user.id, require_manage=not is_creator)

    db.delete(channel)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/channels/{channel_id}/messages")
def list_messages(
    channel_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    channel = db.get(ChatChannel, channel_id)
    if not channel:
        raise api_error(404, "not_found", "Channel not found")
    _assert_channel_access(db, channel, current_user.id)

    rows = db.execute(
        select(ChatMessage, User)
        .join(User, User.id == ChatMessage.author_id)
        .where(ChatMessage.channel_id == channel_id)
        .order_by(ChatMessage.created_at.asc())
        .limit(200)
    ).all()
    return [serialize_chat_message(msg, author) for msg, author in rows]


@router.post("/channels/{channel_id}/messages", status_code=status.HTTP_201_CREATED)
def post_message(
    channel_id: str,
    payload: ChatMessageCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    channel = db.get(ChatChannel, channel_id)
    if not channel:
        raise api_error(404, "not_found", "Channel not found")

    if channel.workspace_id == PERSONAL_WORKSPACE_ID:
        if channel.created_by != current_user.id:
            raise api_error(403, "forbidden", "Not your personal channel")
    else:
        require_org_permission(db, channel.workspace_id, current_user.id, P_DISCUSSION_POST)

    msg = ChatMessage(
        id=create_id("cmsg"),
        channel_id=channel_id,
        author_id=current_user.id,
        body=payload.body.strip(),
    )
    db.add(msg)
    db.commit()
    db.refresh(msg)
    return serialize_chat_message(msg, current_user)
