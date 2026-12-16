"""Workspace analytics & reporting endpoints computed authoritatively on the server."""

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.permissions import PERSONAL_WORKSPACE_ID, require_membership
from app.core.security import get_current_user
from app.db.database import get_db
from app.models.entities import Membership, Project, Task, User
from app.schemas.domain import _display_name, serialize_task

router = APIRouter(prefix="/reports", tags=["reports"])

# Fixed UTC+03:30 offset for Asia/Tehran (Iran abolished DST permanently in 2022)
TEHRAN_TZ = timezone(timedelta(hours=3, minutes=30))


def _tehran_today_iso() -> str:
    """Returns current authoritative date in Asia/Tehran (YYYY-MM-DD) from server UTC clock."""
    return datetime.now(timezone.utc).astimezone(TEHRAN_TZ).strftime("%Y-%m-%d")


@router.get("/summary")
def get_report_summary(
    workspace_id: str = Query(default=PERSONAL_WORKSPACE_ID),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Aggregates KPIs, status/priority distributions, project progress, member workload, and overdue tasks."""
    is_personal = workspace_id == PERSONAL_WORKSPACE_ID
    if is_personal:
        tasks = db.scalars(
            select(Task).where(
                Task.workspace_id == PERSONAL_WORKSPACE_ID,
                Task.created_by == current_user.id,
            )
        ).all()
        projects = db.scalars(
            select(Project).where(
                Project.workspace_id == PERSONAL_WORKSPACE_ID,
                Project.created_by == current_user.id,
            )
        ).all()
        members_rows = []
    else:
        require_membership(db, workspace_id, current_user.id)
        tasks = db.scalars(select(Task).where(Task.workspace_id == workspace_id)).all()
        projects = db.scalars(select(Project).where(Project.workspace_id == workspace_id)).all()
        members_rows = db.execute(
            select(Membership, User)
            .join(User, User.id == Membership.user_id)
            .where(Membership.organization_id == workspace_id)
        ).all()

    today_iso = _tehran_today_iso()
    total = len(tasks)
    by_status = {"todo": 0, "inProgress": 0, "inReview": 0, "done": 0}
    by_priority = {"low": 0, "medium": 0, "high": 0, "urgent": 0}
    overdue_tasks: list[Task] = []

    for task in tasks:
        if task.status in by_status:
            by_status[task.status] += 1
        if task.priority in by_priority:
            by_priority[task.priority] += 1
        if task.status != "done" and task.due_date and task.due_date < today_iso:
            overdue_tasks.append(task)

    overdue_tasks.sort(key=lambda item: item.due_date or "9999-99-99")
    done_count = by_status["done"]
    completion_rate = round((done_count / total) * 100) if total > 0 else 0

    project_breakdown = []
    for proj in projects:
        proj_tasks = [t for t in tasks if t.project_id == proj.id]
        proj_done = sum(1 for t in proj_tasks if t.status == "done")
        proj_total = len(proj_tasks)
        project_breakdown.append(
            {
                "id": proj.id,
                "name": proj.name,
                "status": proj.status,
                "due_date": proj.due_date,
                "total_tasks": proj_total,
                "done_tasks": proj_done,
                "progress": round((proj_done / proj_total) * 100) if proj_total > 0 else 0,
            }
        )

    member_workload = []
    for membership, member_user in members_rows:
        assigned = [t for t in tasks if t.assignee_id == membership.user_id]
        assigned_done = sum(1 for t in assigned if t.status == "done")
        assigned_overdue = sum(
            1 for t in assigned if t.status != "done" and t.due_date and t.due_date < today_iso
        )
        member_workload.append(
            {
                "user_id": membership.user_id,
                "name": _display_name(member_user),
                "avatar_url": member_user.avatar_url if member_user else None,
                "role": membership.role,
                "assigned_total": len(assigned),
                "assigned_done": assigned_done,
                "assigned_overdue": assigned_overdue,
            }
        )
    member_workload.sort(key=lambda item: item["assigned_total"], reverse=True)

    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "reference_date": today_iso,
        "kpi": {
            "total": total,
            "todo": by_status["todo"],
            "in_progress": by_status["inProgress"] + by_status["inReview"],
            "done": done_count,
            "overdue": len(overdue_tasks),
            "completion_rate": completion_rate,
        },
        "by_status": by_status,
        "by_priority": by_priority,
        "projects": project_breakdown,
        "members": member_workload,
        "overdue_tasks": [serialize_task(t) for t in overdue_tasks[:15]],
    }
