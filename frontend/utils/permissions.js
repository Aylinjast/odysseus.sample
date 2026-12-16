// Centralized RBAC. IMPORTANT: this only controls UI visibility and which actions are offered.
// Real authorization MUST be enforced by the FastAPI backend on every request.

import { ROLES, WORKSPACE_TYPES } from "@/models/constants";

export const PERMISSIONS = Object.freeze({
  TASK_CREATE: "task.create",
  TASK_EDIT: "task.edit",
  TASK_DELETE: "task.delete",
  TASK_ASSIGN: "task.assign",
  TASK_COMMENT: "task.comment",
  ORG_VIEW_STRUCTURE: "org.viewStructure",
  ORG_EDIT: "org.edit",
  ORG_INVITE: "org.invite",
  USERS_MANAGE: "users.manage",
  DEPARTMENT_CREATE: "department.create",
  DEPARTMENT_EDIT: "department.edit",
  TEAM_CREATE: "team.create",
  TEAM_EDIT: "team.edit",
  MEMBERS_MANAGE: "members.manage",
  WORKFLOW_COLUMNS_MANAGE: "workflow.columnsManage",
  DISCUSSION_POST: "discussion.post",
});

const P = PERMISSIONS;
const ALL_PERMISSIONS = Object.values(P);

const MATRIX = {
  [ROLES.PERSONAL_OWNER]: [P.TASK_CREATE, P.TASK_EDIT, P.TASK_DELETE],
  [ROLES.ORG_OWNER]: ALL_PERMISSIONS,
  [ROLES.ORG_MANAGER]: ALL_PERMISSIONS,
  [ROLES.DEPARTMENT_MANAGER]: [
    P.TASK_CREATE, P.TASK_EDIT, P.TASK_DELETE, P.TASK_ASSIGN, P.TASK_COMMENT,
    P.ORG_VIEW_STRUCTURE, P.DEPARTMENT_EDIT, P.TEAM_CREATE, P.TEAM_EDIT,
    P.MEMBERS_MANAGE, P.WORKFLOW_COLUMNS_MANAGE, P.DISCUSSION_POST,
  ],
  [ROLES.TEAM_MANAGER]: [
    P.TASK_CREATE, P.TASK_EDIT, P.TASK_DELETE, P.TASK_ASSIGN, P.TASK_COMMENT,
    P.ORG_VIEW_STRUCTURE, P.TEAM_EDIT, P.MEMBERS_MANAGE, P.WORKFLOW_COLUMNS_MANAGE,
    P.DISCUSSION_POST,
  ],
  [ROLES.EMPLOYEE]: [
    P.TASK_CREATE, P.TASK_EDIT, P.TASK_DELETE, P.TASK_COMMENT,
    P.ORG_VIEW_STRUCTURE, P.DISCUSSION_POST,
  ],
};

export function hasPermission(role, permission, context = {}) {
  const allowed = MATRIX[role];
  if (!allowed || !allowed.includes(permission)) return false;
  if (role === ROLES.EMPLOYEE && permission === P.TASK_DELETE) return context.isCreator === true;
  return true;
}

export function isNavItemVisible(itemId, { workspaceType, role }) {
  const isOrganization = workspaceType === WORKSPACE_TYPES.ORGANIZATION;
  if (itemId === "organizationalStructure") {
    return isOrganization && hasPermission(role, P.ORG_VIEW_STRUCTURE);
  }
  if (itemId === "userManagement") {
    return isOrganization && hasPermission(role, P.USERS_MANAGE);
  }
  return true;
}
