"""Server-side RBAC enforcement.

Frontend permission checks only hide UI controls. Every FastAPI route MUST call
`require_permission(...)` so unauthorized API calls are rejected with HTTP 403.
"""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import api_error
from app.models.entities import Membership

PERSONAL_WORKSPACE_ID = "personal"

ROLE_PERSONAL = "personal"
ROLE_OWNER = "owner"
ROLE_MANAGER = "manager"
ROLE_DEPT_MANAGER = "departmentManager"
ROLE_TEAM_MANAGER = "teamManager"
ROLE_EMPLOYEE = "employee"

VALID_ORG_ROLES = {
    ROLE_OWNER,
    ROLE_MANAGER,
    ROLE_DEPT_MANAGER,
    ROLE_TEAM_MANAGER,
    ROLE_EMPLOYEE,
}

P_TASK_CREATE = "task.create"
P_TASK_EDIT = "task.edit"
P_TASK_DELETE = "task.delete"
P_TASK_ASSIGN = "task.assign"
P_TASK_COMMENT = "task.comment"
P_ORG_VIEW = "org.viewStructure"
P_ORG_EDIT = "org.edit"
P_ORG_INVITE = "org.invite"
P_USERS_MANAGE = "users.manage"
P_DEPT_CREATE = "department.create"
P_DEPT_EDIT = "department.edit"
P_TEAM_CREATE = "team.create"
P_TEAM_EDIT = "team.edit"
P_MEMBERS_MANAGE = "members.manage"
P_COLUMNS_MANAGE = "workflow.columnsManage"
P_DISCUSSION_POST = "discussion.post"

ALL_PERMISSIONS = {
    P_TASK_CREATE,
    P_TASK_EDIT,
    P_TASK_DELETE,
    P_TASK_ASSIGN,
    P_TASK_COMMENT,
    P_ORG_VIEW,
    P_ORG_EDIT,
    P_ORG_INVITE,
    P_USERS_MANAGE,
    P_DEPT_CREATE,
    P_DEPT_EDIT,
    P_TEAM_CREATE,
    P_TEAM_EDIT,
    P_MEMBERS_MANAGE,
    P_COLUMNS_MANAGE,
    P_DISCUSSION_POST,
}

MATRIX: dict[str, set[str]] = {
    ROLE_PERSONAL: {P_TASK_CREATE, P_TASK_EDIT, P_TASK_DELETE},
    ROLE_OWNER: ALL_PERMISSIONS,
    ROLE_MANAGER: ALL_PERMISSIONS,
    ROLE_DEPT_MANAGER: {
        P_TASK_CREATE,
        P_TASK_EDIT,
        P_TASK_DELETE,
        P_TASK_ASSIGN,
        P_TASK_COMMENT,
        P_ORG_VIEW,
        P_DEPT_EDIT,
        P_TEAM_CREATE,
        P_TEAM_EDIT,
        P_MEMBERS_MANAGE,
        P_COLUMNS_MANAGE,
        P_DISCUSSION_POST,
    },
    ROLE_TEAM_MANAGER: {
        P_TASK_CREATE,
        P_TASK_EDIT,
        P_TASK_DELETE,
        P_TASK_ASSIGN,
        P_TASK_COMMENT,
        P_ORG_VIEW,
        P_TEAM_EDIT,
        P_MEMBERS_MANAGE,
        P_COLUMNS_MANAGE,
        P_DISCUSSION_POST,
    },
    ROLE_EMPLOYEE: {
        P_TASK_CREATE,
        P_TASK_EDIT,
        P_TASK_DELETE,
        P_TASK_COMMENT,
        P_ORG_VIEW,
        P_DISCUSSION_POST,
    },
}


def has_permission(role: str, permission: str, *, is_creator: bool = False) -> bool:
    allowed = MATRIX.get(role)
    if not allowed or permission not in allowed:
        return False
    if role == ROLE_EMPLOYEE and permission == P_TASK_DELETE:
        return is_creator
    return True


def require_membership(db: Session, org_id: str, user_id: str) -> Membership:
    membership = db.scalar(
        select(Membership).where(
            Membership.organization_id == org_id,
            Membership.user_id == user_id,
        )
    )
    if not membership:
        raise api_error(403, "forbidden", "You are not a member of this organization")
    return membership


def require_org_permission(
    db: Session,
    org_id: str,
    user_id: str,
    permission: str,
    *,
    is_creator: bool = False,
) -> Membership:
    membership = require_membership(db, org_id, user_id)
    if not has_permission(membership.role, permission, is_creator=is_creator):
        raise api_error(403, "forbidden", f"Role '{membership.role}' lacks permission '{permission}'")
    return membership
