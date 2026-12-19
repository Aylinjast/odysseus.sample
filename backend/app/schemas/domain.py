"""Pydantic request/response schemas and serializers for workspaces, org hierarchy, Kanban, projects, chats, and tasks."""

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from app.core.permissions import PERSONAL_WORKSPACE_ID, ROLE_MANAGER, ROLE_OWNER, ROLE_PERSONAL
from app.models.entities import (
    BoardColumn,
    ChatChannel,
    ChatMessage,
    Comment,
    Department,
    Membership,
    Notification,
    Organization,
    Project,
    Task,
    Team,
    User,
)

TASK_PRIORITIES = {"low", "medium", "high", "urgent"}
TASK_STATUSES = {"todo", "inProgress", "inReview", "done"}
PROJECT_STATUSES = {"planning", "active", "onHold", "completed"}


def _display_name(user: User | None) -> str:
    if not user:
        return ""
    full = " ".join(part for part in [user.first_name, user.last_name] if part).strip()
    return (user.display_name or full or user.email or user.phone or user.id).strip()


# ---------- Workspaces & Organizations ----------
class OrganizationCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    description: str = ""


class OrganizationUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    name: str | None = Field(default=None, min_length=1, max_length=160)
    description: str | None = None
    logo_url: str | None = None


class JoinOrganizationRequest(BaseModel):
    code: str = Field(min_length=2, max_length=32)


class DepartmentCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    description: str = ""


class DepartmentUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    name: str | None = Field(default=None, min_length=1, max_length=160)
    description: str | None = None


class TeamCreateRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    name: str = Field(min_length=1, max_length=160)
    description: str = ""
    department_id: str | None = None
    member_ids: list[str] = Field(default_factory=list)


class TeamUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    name: str | None = Field(default=None, min_length=1, max_length=160)
    description: str | None = None
    department_id: str | None = None
    member_ids: list[str] | None = None


class TeamMembersUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    member_ids: list[str] = Field(default_factory=list)


class MemberRoleUpdateRequest(BaseModel):
    role: str


class BoardColumnCreateRequest(BaseModel):
    title: str = Field(min_length=1, max_length=120)


# ---------- Projects ----------
class ProjectCreateRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    workspace_id: str = PERSONAL_WORKSPACE_ID
    name: str = Field(min_length=1, max_length=180)
    description: str = ""
    status: str = "active"
    due_date: str | None = None
    department_id: str | None = None
    team_id: str | None = None


class ProjectUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    name: str | None = Field(default=None, min_length=1, max_length=180)
    description: str | None = None
    status: str | None = None
    due_date: str | None = None
    department_id: str | None = None
    team_id: str | None = None


# ---------- Chats ----------
class ChatChannelCreateRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    workspace_id: str = PERSONAL_WORKSPACE_ID
    name: str = Field(min_length=1, max_length=120)
    description: str = ""
    team_id: str | None = None


class ChatMessageCreateRequest(BaseModel):
    body: str = Field(min_length=1, max_length=4000)


# ---------- Tasks & Comments ----------
class TaskCreateRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    workspace_id: str = PERSONAL_WORKSPACE_ID
    title: str = Field(min_length=1, max_length=255)
    description: str = ""
    due_date: str | None = None
    due_time: str | None = None
    priority: str = "medium"
    status: str = "todo"
    project_id: str | None = None
    department_id: str | None = None
    team_id: str | None = None
    assignee_id: str | None = None
    column_id: str | None = None
    subtasks: list[dict[str, Any]] = Field(default_factory=list)


class TaskUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    title: str | None = Field(default=None, min_length=1, max_length=255)
    description: str | None = None
    due_date: str | None = None
    due_time: str | None = None
    priority: str | None = None
    status: str | None = None
    project_id: str | None = None
    department_id: str | None = None
    team_id: str | None = None
    assignee_id: str | None = None
    column_id: str | None = None
    subtasks: list[dict[str, Any]] | None = None


class CommentCreateRequest(BaseModel):
    body: str = Field(min_length=1, max_length=4000)


class AiChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    history: list[dict[str, Any]] = Field(default_factory=list)
    locale: str = "fa"
    workspace_id: str = PERSONAL_WORKSPACE_ID


# ---------- Serializers ----------
def serialize_workspace(org: Organization, role: str) -> dict[str, Any]:
    can_see_invite = role in (ROLE_OWNER, ROLE_MANAGER)
    return {
        "id": org.id,
        "type": "organization",
        "name": org.name,
        "description": org.description or "",
        "logo_url": org.logo_url,
        "role": role,
        "invite_code": org.invite_code if can_see_invite else None,
    }


def personal_workspace_dict() -> dict[str, Any]:
    return {
        "id": PERSONAL_WORKSPACE_ID,
        "type": "personal",
        "name": None,
        "description": "",
        "logo_url": None,
        "role": ROLE_PERSONAL,
        "invite_code": None,
    }


def serialize_organization(org: Organization, role: str) -> dict[str, Any]:
    can_see_invite = role in (ROLE_OWNER, ROLE_MANAGER)
    return {
        "id": org.id,
        "name": org.name,
        "description": org.description or "",
        "logo_url": org.logo_url,
        "owner_id": org.owner_id,
        "invite_code": org.invite_code if can_see_invite else None,
        "created_at": org.created_at.isoformat() if isinstance(org.created_at, datetime) else str(org.created_at),
    }


def serialize_department(dept: Department) -> dict[str, Any]:
    return {
        "id": dept.id,
        "organization_id": dept.organization_id,
        "name": dept.name,
        "description": dept.description or "",
        "created_at": dept.created_at.isoformat() if isinstance(dept.created_at, datetime) else str(dept.created_at),
    }


def serialize_team(team: Team, *, member_ids: list[str] | None = None) -> dict[str, Any]:
    return {
        "id": team.id,
        "organization_id": team.organization_id,
        "department_id": team.department_id,
        "name": team.name,
        "description": team.description or "",
        "member_ids": list(member_ids or []),
        "created_at": team.created_at.isoformat() if isinstance(team.created_at, datetime) else str(team.created_at),
    }


def serialize_member(membership: Membership, user: User | None) -> dict[str, Any]:
    return {
        "user_id": membership.user_id,
        "role": membership.role,
        "joined_at": membership.joined_at.isoformat()
        if isinstance(membership.joined_at, datetime)
        else str(membership.joined_at),
        "name": _display_name(user),
        "email": (user.email or "") if user else "",
        "avatar_url": user.avatar_url if user else None,
        "job_title": (user.job_title or "") if user else "",
    }


def serialize_column(col: BoardColumn) -> dict[str, Any]:
    return {
        "id": col.id,
        "organization_id": col.organization_id,
        "team_id": col.team_id,
        "key": col.key,
        "title": col.title,
        "order": col.order,
    }


def serialize_project(project: Project, *, total_tasks: int = 0, done_tasks: int = 0) -> dict[str, Any]:
    progress = round((done_tasks / total_tasks) * 100) if total_tasks > 0 else 0
    return {
        "id": project.id,
        "workspace_id": project.workspace_id,
        "created_by": project.created_by,
        "name": project.name,
        "description": project.description or "",
        "status": project.status,
        "due_date": project.due_date,
        "department_id": project.department_id,
        "team_id": project.team_id,
        "total_tasks": total_tasks,
        "done_tasks": done_tasks,
        "progress": progress,
        "created_at": project.created_at.isoformat() if isinstance(project.created_at, datetime) else str(project.created_at),
        "updated_at": project.updated_at.isoformat() if isinstance(project.updated_at, datetime) else str(project.updated_at),
    }


def serialize_task(task: Task) -> dict[str, Any]:
    return {
        "id": task.id,
        "workspace_id": task.workspace_id,
        "created_by": task.created_by,
        "title": task.title,
        "description": task.description or "",
        "due_date": task.due_date,
        "due_time": task.due_time,
        "priority": task.priority,
        "status": task.status,
        "project_id": task.project_id,
        "department_id": task.department_id,
        "team_id": task.team_id,
        "assignee_id": task.assignee_id,
        "column_id": task.column_id or task.status,
        "subtasks": list(task.subtasks or []),
        "created_at": task.created_at.isoformat() if isinstance(task.created_at, datetime) else str(task.created_at),
        "updated_at": task.updated_at.isoformat() if isinstance(task.updated_at, datetime) else str(task.updated_at),
    }


def serialize_comment(comment: Comment, author: User | None) -> dict[str, Any]:
    return {
        "id": comment.id,
        "task_id": comment.task_id,
        "author_id": comment.author_id,
        "body": comment.body,
        "created_at": comment.created_at.isoformat()
        if isinstance(comment.created_at, datetime)
        else str(comment.created_at),
        "author_name": _display_name(author),
        "author_avatar": author.avatar_url if author else None,
    }


def serialize_chat_channel(channel: ChatChannel, *, message_count: int = 0) -> dict[str, Any]:
    return {
        "id": channel.id,
        "workspace_id": channel.workspace_id,
        "created_by": channel.created_by,
        "name": channel.name,
        "description": channel.description or "",
        "team_id": channel.team_id,
        "is_default": bool(channel.is_default),
        "message_count": message_count,
        "created_at": channel.created_at.isoformat()
        if isinstance(channel.created_at, datetime)
        else str(channel.created_at),
    }


def serialize_chat_message(msg: ChatMessage, author: User | None) -> dict[str, Any]:
    return {
        "id": msg.id,
        "channel_id": msg.channel_id,
        "author_id": msg.author_id,
        "body": msg.body,
        "created_at": msg.created_at.isoformat()
        if isinstance(msg.created_at, datetime)
        else str(msg.created_at),
        "author_name": _display_name(author),
        "author_avatar": author.avatar_url if author else None,
    }


def serialize_notification(notif: Notification) -> dict[str, Any]:
    return {
        "id": notif.id,
        "user_id": notif.user_id,
        "title": notif.title,
        "body": notif.body or "",
        "read": bool(notif.read),
        "created_at": notif.created_at.isoformat()
        if isinstance(notif.created_at, datetime)
        else str(notif.created_at),
    }
