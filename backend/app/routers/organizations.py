"""Workspaces, 3-level organizational hierarchy (Org -> Dept -> Team), members, and Kanban columns."""

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.errors import api_error
from app.core.ids import create_id, generate_invite_code
from app.core.permissions import (
    P_COLUMNS_MANAGE,
    P_DEPT_CREATE,
    P_DEPT_EDIT,
    P_MEMBERS_MANAGE,
    P_ORG_EDIT,
    P_TEAM_CREATE,
    P_TEAM_EDIT,
    ROLE_EMPLOYEE,
    ROLE_OWNER,
    VALID_ORG_ROLES,
    require_membership,
    require_org_permission,
)
from app.core.phone import normalize_digits
from app.core.security import get_current_user
from app.db.database import get_db
from app.models.entities import BoardColumn, Department, Membership, Organization, Task, Team, User
from app.schemas.domain import (
    BoardColumnCreateRequest,
    DepartmentCreateRequest,
    DepartmentUpdateRequest,
    JoinOrganizationRequest,
    MemberRoleUpdateRequest,
    OrganizationCreateRequest,
    OrganizationUpdateRequest,
    TeamCreateRequest,
    TeamUpdateRequest,
    personal_workspace_dict,
    serialize_column,
    serialize_department,
    serialize_member,
    serialize_organization,
    serialize_team,
    serialize_workspace,
)

router = APIRouter(tags=["organizations"])

DEFAULT_COLUMNS = [
    ("todo", "در صف انجام"),
    ("inProgress", "در حال انجام"),
    ("inReview", "در حال بررسی"),
    ("done", "انجام شده"),
]


# ---------- Workspaces ----------
@router.get("/workspaces")
def list_workspaces(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = db.execute(
        select(Membership, Organization)
        .join(Organization, Organization.id == Membership.organization_id)
        .where(Membership.user_id == current_user.id)
        .order_by(Organization.created_at.asc())
    ).all()

    owned = []
    member = []
    for membership, org in rows:
        ws = serialize_workspace(org, membership.role)
        (owned if membership.role == ROLE_OWNER else member).append(ws)

    return {
        "personal": personal_workspace_dict(),
        "owned": owned,
        "member": member,
    }


@router.post("/organizations", status_code=status.HTTP_201_CREATED)
def create_organization(
    payload: OrganizationCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # Ensure invite code uniqueness
    invite_code = generate_invite_code()
    while db.scalar(select(Organization).where(Organization.invite_code == invite_code)):
        invite_code = generate_invite_code()

    org = Organization(
        id=create_id("org"),
        name=payload.name.strip(),
        description=payload.description.strip(),
        owner_id=current_user.id,
        invite_code=invite_code,
    )
    membership = Membership(
        organization_id=org.id,
        user_id=current_user.id,
        role=ROLE_OWNER,
    )
    db.add(org)
    db.add(membership)
    db.commit()
    db.refresh(org)

    return serialize_workspace(org, ROLE_OWNER)


@router.post("/organizations/join")
def join_organization(
    payload: JoinOrganizationRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    code = normalize_digits(payload.code).strip().upper()
    org = db.scalar(select(Organization).where(Organization.invite_code == code))
    if not org:
        raise api_error(404, "invalid_invite_code", "Invite code not found")

    existing = db.scalar(
        select(Membership).where(
            Membership.organization_id == org.id,
            Membership.user_id == current_user.id,
        )
    )
    if existing:
        return {"status": "joined", "workspace": serialize_workspace(org, existing.role)}

    membership = Membership(
        organization_id=org.id,
        user_id=current_user.id,
        role=ROLE_EMPLOYEE,
    )
    db.add(membership)
    db.commit()
    return {"status": "joined", "workspace": serialize_workspace(org, ROLE_EMPLOYEE)}


# ---------- Organization Hierarchy & CRUD ----------
@router.get("/organizations/{org_id}/hierarchy")
def get_hierarchy(
    org_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    membership = require_membership(db, org_id, current_user.id)
    org = db.get(Organization, org_id)
    if not org:
        raise api_error(404, "not_found", "Organization not found")

    departments = db.scalars(
        select(Department).where(Department.organization_id == org_id).order_by(Department.created_at.asc())
    ).all()
    teams = db.scalars(
        select(Team).where(Team.organization_id == org_id).order_by(Team.created_at.asc())
    ).all()
    member_rows = db.execute(
        select(Membership, User)
        .join(User, User.id == Membership.user_id)
        .where(Membership.organization_id == org_id)
        .order_by(Membership.joined_at.asc())
    ).all()

    return {
        "organization": serialize_organization(org, membership.role),
        "departments": [serialize_department(d) for d in departments],
        "teams": [serialize_team(tm) for tm in teams],
        "members": [serialize_member(m, u) for m, u in member_rows],
    }


@router.patch("/organizations/{org_id}")
def update_organization(
    org_id: str,
    payload: OrganizationUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    membership = require_org_permission(db, org_id, current_user.id, P_ORG_EDIT)
    org = db.get(Organization, org_id)
    if not org:
        raise api_error(404, "not_found", "Organization not found")

    updates = payload.model_dump(exclude_unset=True)
    if "name" in updates and updates["name"]:
        org.name = updates["name"].strip()
    if "description" in updates and updates["description"] is not None:
        org.description = updates["description"].strip()
    if "logo_url" in updates:
        org.logo_url = updates["logo_url"]

    db.add(org)
    db.commit()
    db.refresh(org)
    return serialize_organization(org, membership.role)


@router.delete("/organizations/{org_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_organization(
    org_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_org_permission(db, org_id, current_user.id, P_ORG_EDIT)
    org = db.get(Organization, org_id)
    if not org:
        raise api_error(404, "not_found", "Organization not found")

    # Tasks reference workspace_id as a logical key ("personal" or org_id), so remove org tasks explicitly.
    org_tasks = db.scalars(select(Task).where(Task.workspace_id == org_id)).all()
    for task in org_tasks:
        db.delete(task)

    db.delete(org)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------- Departments ----------
@router.post("/organizations/{org_id}/departments", status_code=status.HTTP_201_CREATED)
def create_department(
    org_id: str,
    payload: DepartmentCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_org_permission(db, org_id, current_user.id, P_DEPT_CREATE)
    dept = Department(
        id=create_id("dept"),
        organization_id=org_id,
        name=payload.name.strip(),
        description=payload.description.strip(),
    )
    db.add(dept)
    db.commit()
    db.refresh(dept)
    return serialize_department(dept)


@router.patch("/departments/{dept_id}")
def update_department(
    dept_id: str,
    payload: DepartmentUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    dept = db.get(Department, dept_id)
    if not dept:
        raise api_error(404, "not_found", "Department not found")
    require_org_permission(db, dept.organization_id, current_user.id, P_DEPT_EDIT)

    updates = payload.model_dump(exclude_unset=True)
    if "name" in updates and updates["name"]:
        dept.name = updates["name"].strip()
    if "description" in updates and updates["description"] is not None:
        dept.description = updates["description"].strip()

    db.add(dept)
    db.commit()
    db.refresh(dept)
    return serialize_department(dept)


@router.delete("/departments/{dept_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_department(
    dept_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    dept = db.get(Department, dept_id)
    if not dept:
        raise api_error(404, "not_found", "Department not found")
    require_org_permission(db, dept.organization_id, current_user.id, P_DEPT_EDIT)

    # Detach tasks belonging to this department cleanly
    dept_tasks = db.scalars(select(Task).where(Task.department_id == dept_id)).all()
    for task in dept_tasks:
        task.department_id = None
        task.team_id = None

    db.delete(dept)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------- Teams ----------
@router.post("/departments/{dept_id}/teams", status_code=status.HTTP_201_CREATED)
def create_team(
    dept_id: str,
    payload: TeamCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    dept = db.get(Department, dept_id)
    if not dept:
        raise api_error(404, "not_found", "Department not found")
    require_org_permission(db, dept.organization_id, current_user.id, P_TEAM_CREATE)

    team = Team(
        id=create_id("team"),
        organization_id=dept.organization_id,
        department_id=dept.id,
        name=payload.name.strip(),
        description=payload.description.strip(),
    )
    db.add(team)
    db.commit()
    db.refresh(team)
    return serialize_team(team)


@router.patch("/teams/{team_id}")
def update_team(
    team_id: str,
    payload: TeamUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    team = db.get(Team, team_id)
    if not team:
        raise api_error(404, "not_found", "Team not found")
    require_org_permission(db, team.organization_id, current_user.id, P_TEAM_EDIT)

    updates = payload.model_dump(exclude_unset=True)
    if "name" in updates and updates["name"]:
        team.name = updates["name"].strip()
    if "description" in updates and updates["description"] is not None:
        team.description = updates["description"].strip()

    db.add(team)
    db.commit()
    db.refresh(team)
    return serialize_team(team)


@router.delete("/teams/{team_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_team(
    team_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    team = db.get(Team, team_id)
    if not team:
        raise api_error(404, "not_found", "Team not found")
    require_org_permission(db, team.organization_id, current_user.id, P_TEAM_EDIT)

    team_tasks = db.scalars(select(Task).where(Task.team_id == team_id)).all()
    for task in team_tasks:
        task.team_id = None

    db.delete(team)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------- Member Role Management ----------
@router.patch("/organizations/{org_id}/members/{target_user_id}")
def update_member_role(
    org_id: str,
    target_user_id: str,
    payload: MemberRoleUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_org_permission(db, org_id, current_user.id, P_MEMBERS_MANAGE)
    if payload.role not in VALID_ORG_ROLES:
        raise api_error(422, "validation_error", "Invalid organization role")

    membership = db.scalar(
        select(Membership).where(
            Membership.organization_id == org_id,
            Membership.user_id == target_user_id,
        )
    )
    if not membership:
        raise api_error(404, "not_found", "Member not found")

    membership.role = payload.role
    db.add(membership)
    db.commit()
    db.refresh(membership)

    user = db.get(User, target_user_id)
    return serialize_member(membership, user)


# ---------- Kanban Board Columns ----------
@router.get("/teams/{team_id}/columns")
def list_board_columns(
    team_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    team = db.get(Team, team_id)
    if not team:
        raise api_error(404, "not_found", "Team not found")
    require_membership(db, team.organization_id, current_user.id)

    columns = db.scalars(
        select(BoardColumn).where(BoardColumn.team_id == team_id).order_by(BoardColumn.order.asc())
    ).all()

    if not columns:
        columns = [
            BoardColumn(id=f"{team_id}_{key}", team_id=team_id, key=key, title=title, order=idx)
            for idx, (key, title) in enumerate(DEFAULT_COLUMNS)
        ]
        db.add_all(columns)
        db.commit()

    return [serialize_column(c) for c in columns]


@router.post("/teams/{team_id}/columns", status_code=status.HTTP_201_CREATED)
def create_board_column(
    team_id: str,
    payload: BoardColumnCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    team = db.get(Team, team_id)
    if not team:
        raise api_error(404, "not_found", "Team not found")
    require_org_permission(db, team.organization_id, current_user.id, P_COLUMNS_MANAGE)

    existing = db.scalars(select(BoardColumn).where(BoardColumn.team_id == team_id)).all()
    col = BoardColumn(
        id=create_id("col"),
        team_id=team_id,
        key=None,
        title=payload.title.strip(),
        order=len(existing),
    )
    db.add(col)
    db.commit()
    db.refresh(col)
    return serialize_column(col)


@router.delete("/columns/{column_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_board_column(
    column_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    col = db.get(BoardColumn, column_id)
    if not col:
        return Response(status_code=status.HTTP_204_NO_CONTENT)

    team = db.get(Team, col.team_id)
    if team:
        require_org_permission(db, team.organization_id, current_user.id, P_COLUMNS_MANAGE)

    remaining = db.scalars(
        select(BoardColumn)
        .where(BoardColumn.team_id == col.team_id, BoardColumn.id != column_id)
        .order_by(BoardColumn.order.asc())
    ).all()
    fallback_col_id = remaining[0].id if remaining else "todo"

    affected_tasks = db.scalars(
        select(Task).where(Task.team_id == col.team_id, Task.column_id == column_id)
    ).all()
    for task in affected_tasks:
        task.column_id = fallback_col_id

    db.execute(delete(BoardColumn).where(BoardColumn.id == column_id))
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
