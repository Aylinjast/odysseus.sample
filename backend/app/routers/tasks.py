"""Task CRUD and Task Comments endpoints with workspace isolation and server-side RBAC."""

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import api_error
from app.core.ids import create_id
from app.core.permissions import (
    PERSONAL_WORKSPACE_ID,
    P_TASK_ASSIGN,
    P_TASK_COMMENT,
    P_TASK_CREATE,
    P_TASK_DELETE,
    P_TASK_EDIT,
    require_membership,
    require_org_permission,
)
from app.core.security import get_current_user
from app.db.database import get_db
from app.models.entities import Comment, Task, User
from app.schemas.domain import (
    TASK_PRIORITIES,
    TASK_STATUSES,
    CommentCreateRequest,
    TaskCreateRequest,
    TaskUpdateRequest,
    serialize_comment,
    serialize_task,
)

router = APIRouter(prefix="/tasks", tags=["tasks"])


def _assert_task_access(db: Session, task: Task, user_id: str, permission: str | None = None):
    """Verifies personal ownership or organization RBAC permission for a task."""
    if task.workspace_id == PERSONAL_WORKSPACE_ID:
        if task.created_by != user_id:
            raise api_error(403, "forbidden", "Not your personal task")
        return

    if permission:
        require_org_permission(
            db,
            task.workspace_id,
            user_id,
            permission,
            is_creator=(task.created_by == user_id),
        )
    else:
        require_membership(db, task.workspace_id, user_id)


@router.get("")
def list_tasks(
    workspace_id: str = Query(default=PERSONAL_WORKSPACE_ID),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if workspace_id == PERSONAL_WORKSPACE_ID:
        stmt = select(Task).where(
            Task.workspace_id == PERSONAL_WORKSPACE_ID,
            Task.created_by == current_user.id,
        )
    else:
        require_membership(db, workspace_id, current_user.id)
        stmt = select(Task).where(Task.workspace_id == workspace_id)

    tasks = db.scalars(stmt.order_by(Task.created_at.asc())).all()
    return [serialize_task(t) for t in tasks]


@router.post("", status_code=status.HTTP_201_CREATED)
def create_task(
    payload: TaskCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.workspace_id != PERSONAL_WORKSPACE_ID:
        require_org_permission(db, payload.workspace_id, current_user.id, P_TASK_CREATE)
        if payload.assignee_id:
            require_org_permission(db, payload.workspace_id, current_user.id, P_TASK_ASSIGN)

    priority = payload.priority if payload.priority in TASK_PRIORITIES else "medium"
    task_status = payload.status if payload.status in TASK_STATUSES else "todo"
    due_date = payload.due_date or None
    due_time = payload.due_time if due_date and payload.due_time else None

    task = Task(
        id=create_id("task"),
        workspace_id=payload.workspace_id,
        created_by=current_user.id,
        title=payload.title.strip(),
        description=payload.description.strip(),
        due_date=due_date,
        due_time=due_time,
        priority=priority,
        status=task_status,
        project_id=payload.project_id or None,
        department_id=payload.department_id,
        team_id=payload.team_id,
        assignee_id=payload.assignee_id,
        column_id=payload.column_id or task_status,
        subtasks=list(payload.subtasks or []),
    )
    db.add(task)
    db.commit()
    db.refresh(task)
    return serialize_task(task)


@router.patch("/{task_id}")
def update_task(
    task_id: str,
    payload: TaskUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    task = db.get(Task, task_id)
    if not task:
        raise api_error(404, "not_found", "Task not found")
    _assert_task_access(db, task, current_user.id, P_TASK_EDIT)

    updates = payload.model_dump(exclude_unset=True)

    if (
        "assignee_id" in updates
        and updates["assignee_id"] != task.assignee_id
        and task.workspace_id != PERSONAL_WORKSPACE_ID
    ):
        require_org_permission(db, task.workspace_id, current_user.id, P_TASK_ASSIGN)

    if "priority" in updates and updates["priority"] not in TASK_PRIORITIES:
        raise api_error(422, "validation_error", "Invalid priority")
    if "status" in updates and updates["status"] not in TASK_STATUSES:
        raise api_error(422, "validation_error", "Invalid status")

    for field, value in updates.items():
        if field == "title" and value is not None:
            value = value.strip()
        elif field == "description" and value is not None:
            value = value.strip()
        elif field == "subtasks" and value is not None:
            value = list(value)
        setattr(task, field, value)

    if not task.due_date:
        task.due_time = None

    db.add(task)
    db.commit()
    db.refresh(task)
    return serialize_task(task)


@router.delete("/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_task(
    task_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    task = db.get(Task, task_id)
    if not task:
        raise api_error(404, "not_found", "Task not found")
    _assert_task_access(db, task, current_user.id, P_TASK_DELETE)

    db.delete(task)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{task_id}/comments")
def list_task_comments(
    task_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    task = db.get(Task, task_id)
    if not task:
        raise api_error(404, "not_found", "Task not found")
    _assert_task_access(db, task, current_user.id)

    rows = db.execute(
        select(Comment, User)
        .join(User, User.id == Comment.author_id)
        .where(Comment.task_id == task_id)
        .order_by(Comment.created_at.asc())
    ).all()
    return [serialize_comment(c, u) for c, u in rows]


@router.post("/{task_id}/comments", status_code=status.HTTP_201_CREATED)
def add_task_comment(
    task_id: str,
    payload: CommentCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    task = db.get(Task, task_id)
    if not task:
        raise api_error(404, "not_found", "Task not found")
    _assert_task_access(db, task, current_user.id, P_TASK_COMMENT)

    comment = Comment(
        id=create_id("cmt"),
        task_id=task_id,
        author_id=current_user.id,
        body=payload.body.strip(),
    )
    db.add(comment)
    db.commit()
    db.refresh(comment)
    return serialize_comment(comment, current_user)
