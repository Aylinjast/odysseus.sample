"""Project management endpoints with real-time task progress aggregation."""

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import api_error
from app.core.ids import create_id
from app.core.permissions import (
    PERSONAL_WORKSPACE_ID,
    P_TASK_CREATE,
    P_TEAM_EDIT,
    require_membership,
    require_org_permission,
)
from app.core.security import get_current_user
from app.db.database import get_db
from app.models.entities import Project, Task, User
from app.schemas.domain import (
    PROJECT_STATUSES,
    ProjectCreateRequest,
    ProjectUpdateRequest,
    serialize_project,
)

router = APIRouter(prefix="/projects", tags=["projects"])


def _assert_project_access(db: Session, project: Project, user_id: str, *, require_manage: bool = False):
    """Verifies ownership for personal projects or membership/RBAC for organization projects."""
    if project.workspace_id == PERSONAL_WORKSPACE_ID:
        if project.created_by != user_id:
            raise api_error(403, "forbidden", "Not your personal project")
        return

    if require_manage:
        require_org_permission(db, project.workspace_id, user_id, P_TEAM_EDIT)
    else:
        require_membership(db, project.workspace_id, user_id)


def _compute_task_counts(db: Session, workspace_id: str, user_id: str) -> dict[str, tuple[int, int]]:
    """Computes (total_tasks, done_tasks) per project_id in one lightweight query."""
    if workspace_id == PERSONAL_WORKSPACE_ID:
        stmt = select(Task.project_id, Task.status).where(
            Task.workspace_id == PERSONAL_WORKSPACE_ID,
            Task.created_by == user_id,
            Task.project_id.is_not(None),
        )
    else:
        stmt = select(Task.project_id, Task.status).where(
            Task.workspace_id == workspace_id,
            Task.project_id.is_not(None),
        )

    counts: dict[str, list[int]] = {}
    for proj_id, task_status in db.execute(stmt).all():
        if not proj_id:
            continue
        bucket = counts.setdefault(proj_id, [0, 0])
        bucket[0] += 1
        if task_status == "done":
            bucket[1] += 1

    return {k: (v[0], v[1]) for k, v in counts.items()}


@router.get("")
def list_projects(
    workspace_id: str = Query(default=PERSONAL_WORKSPACE_ID),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if workspace_id == PERSONAL_WORKSPACE_ID:
        stmt = select(Project).where(
            Project.workspace_id == PERSONAL_WORKSPACE_ID,
            Project.created_by == current_user.id,
        )
    else:
        require_membership(db, workspace_id, current_user.id)
        stmt = select(Project).where(Project.workspace_id == workspace_id)

    projects = db.scalars(stmt.order_by(Project.created_at.desc())).all()
    counts = _compute_task_counts(db, workspace_id, current_user.id)
    return [
        serialize_project(p, total_tasks=counts.get(p.id, (0, 0))[0], done_tasks=counts.get(p.id, (0, 0))[1])
        for p in projects
    ]


@router.post("", status_code=status.HTTP_201_CREATED)
def create_project(
    payload: ProjectCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.workspace_id != PERSONAL_WORKSPACE_ID:
        require_org_permission(db, payload.workspace_id, current_user.id, P_TASK_CREATE)

    proj_status = payload.status if payload.status in PROJECT_STATUSES else "active"
    project = Project(
        id=create_id("proj"),
        workspace_id=payload.workspace_id,
        created_by=current_user.id,
        name=payload.name.strip(),
        description=payload.description.strip(),
        status=proj_status,
        due_date=payload.due_date or None,
        department_id=payload.department_id or None,
        team_id=payload.team_id or None,
    )
    db.add(project)
    db.commit()
    db.refresh(project)
    return serialize_project(project)


@router.patch("/{project_id}")
def update_project(
    project_id: str,
    payload: ProjectUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = db.get(Project, project_id)
    if not project:
        raise api_error(404, "not_found", "Project not found")

    is_creator = project.created_by == current_user.id
    _assert_project_access(db, project, current_user.id, require_manage=not is_creator)

    updates = payload.model_dump(exclude_unset=True)
    if "status" in updates and updates["status"] not in PROJECT_STATUSES:
        raise api_error(422, "validation_error", "Invalid project status")

    for field, value in updates.items():
        if field in ("name", "description") and value is not None:
            value = value.strip()
        setattr(project, field, value)

    db.add(project)
    db.commit()
    db.refresh(project)

    counts = _compute_task_counts(db, project.workspace_id, current_user.id)
    total, done = counts.get(project.id, (0, 0))
    return serialize_project(project, total_tasks=total, done_tasks=done)


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(
    project_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = db.get(Project, project_id)
    if not project:
        raise api_error(404, "not_found", "Project not found")

    is_creator = project.created_by == current_user.id
    _assert_project_access(db, project, current_user.id, require_manage=not is_creator)

    linked_tasks = db.scalars(select(Task).where(Task.project_id == project_id)).all()
    for task in linked_tasks:
        task.project_id = None

    db.delete(project)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
