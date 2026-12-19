// Backend contract (FastAPI):
//   GET    /organizations/:orgId/hierarchy          -> { organization, departments, teams, members }
//   PATCH  /organizations/:orgId                    -> organization
//   POST   /organizations/:orgId/departments        -> department
//   PATCH  /departments/:deptId                     -> department
//   DELETE /departments/:deptId                     -> 204
//   POST   /organizations/:orgId/teams              -> team (standalone or with department_id)
//   POST   /departments/:deptId/teams               -> team
//   PATCH  /teams/:teamId                           -> team
//   PUT    /teams/:teamId/members                   -> team
//   DELETE /teams/:teamId                           -> 204
//   PATCH  /organizations/:orgId/members/:userId    -> member
//   GET    /organizations/:orgId/columns            -> column[]
//   POST   /organizations/:orgId/columns            -> column
//   GET    /teams/:teamId/columns                   -> column[]
//   POST   /teams/:teamId/columns                   -> column
//   DELETE /columns/:columnId                       -> 204
//   GET    /tasks/:taskId/comments                  -> comment[]
//   POST   /tasks/:taskId/comments                  -> comment
import { USE_MOCK, request } from "./apiClient";
import * as organizationAdapter from "@/mocks/organizationAdapter";

// Fetches organization overview, departments, teams (including memberIds), and members.
export async function getHierarchy(orgId) {
  if (USE_MOCK) return organizationAdapter.getHierarchy(orgId);
  return request(`/organizations/${encodeURIComponent(orgId)}/hierarchy`);
}

// Updates organization metadata such as name, description, or logo.
export async function updateOrganization(orgId, patch) {
  if (USE_MOCK) return organizationAdapter.updateOrganization(orgId, patch);
  return request(`/organizations/${encodeURIComponent(orgId)}`, { method: "PATCH", body: patch });
}

// Creates a new department inside an organization.
export async function createDepartment({ orgId, name, description }) {
  if (USE_MOCK) return organizationAdapter.createDepartment({ orgId, name, description });
  return request(`/organizations/${encodeURIComponent(orgId)}/departments`, {
    method: "POST",
    body: { name, description },
  });
}

// Updates an existing department's name or description.
export async function updateDepartment(deptId, patch) {
  if (USE_MOCK) return organizationAdapter.updateDepartment(deptId, patch);
  return request(`/departments/${encodeURIComponent(deptId)}`, { method: "PATCH", body: patch });
}

// Deletes a department and detaches its tasks cleanly.
export async function deleteDepartment(deptId) {
  if (USE_MOCK) return organizationAdapter.deleteDepartment(deptId);
  return request(`/departments/${encodeURIComponent(deptId)}`, { method: "DELETE" });
}

// Creates a team either inside a department or directly under the organization when departmentId is null.
export async function createTeam({ orgId, departmentId = null, name, description = "", memberIds = [] }) {
  if (USE_MOCK) {
    return organizationAdapter.createTeam({ orgId, departmentId, name, description, memberIds });
  }
  const cleanDeptId = departmentId ? String(departmentId).trim() : "";
  if (cleanDeptId) {
    return request(`/departments/${encodeURIComponent(cleanDeptId)}/teams`, {
      method: "POST",
      body: { name, description, memberIds },
    });
  }
  return request(`/organizations/${encodeURIComponent(orgId)}/teams`, {
    method: "POST",
    body: { name, description, departmentId: null, memberIds },
  });
}

// Updates a team's metadata, optional parent department, or member list.
export async function updateTeam(teamId, patch) {
  if (USE_MOCK) return organizationAdapter.updateTeam(teamId, patch);
  return request(`/teams/${encodeURIComponent(teamId)}`, { method: "PATCH", body: patch });
}

// Replaces the full member list assigned to a team.
export async function updateTeamMembers({ teamId, memberIds = [] }) {
  if (USE_MOCK) return organizationAdapter.updateTeam(teamId, { memberIds });
  return request(`/teams/${encodeURIComponent(teamId)}/members`, {
    method: "PUT",
    body: { memberIds },
  });
}

// Deletes a team while preserving its workspace tasks.
export async function deleteTeam(teamId) {
  if (USE_MOCK) return organizationAdapter.deleteTeam(teamId);
  return request(`/teams/${encodeURIComponent(teamId)}`, { method: "DELETE" });
}

// Updates an organization member's RBAC role.
export async function updateMemberRole({ orgId, userId, role }) {
  if (USE_MOCK) return organizationAdapter.updateMemberRole({ orgId, userId, role });
  return request(`/organizations/${encodeURIComponent(orgId)}/members/${encodeURIComponent(userId)}`, {
    method: "PATCH",
    body: { role },
  });
}

// Lists Kanban board columns for an organization-level board (no department/team required).
export async function listOrgBoardColumns(orgId, locale = "fa") {
  if (USE_MOCK) return organizationAdapter.listBoardColumns(`org_${orgId}`, locale);
  return request(`/organizations/${encodeURIComponent(orgId)}/columns`);
}

// Creates a custom Kanban board column on an organization-level board.
export async function createOrgBoardColumn({ orgId, title }) {
  if (USE_MOCK) return organizationAdapter.createBoardColumn({ teamId: `org_${orgId}`, title });
  return request(`/organizations/${encodeURIComponent(orgId)}/columns`, {
    method: "POST",
    body: { title },
  });
}

// Lists Kanban board columns for a specific team.
export async function listBoardColumns(teamId, locale = "fa") {
  if (USE_MOCK) return organizationAdapter.listBoardColumns(teamId, locale);
  return request(`/teams/${encodeURIComponent(teamId)}/columns`);
}

// Creates a custom Kanban board column for a specific team.
export async function createBoardColumn({ teamId, title }) {
  if (USE_MOCK) return organizationAdapter.createBoardColumn({ teamId, title });
  return request(`/teams/${encodeURIComponent(teamId)}/columns`, { method: "POST", body: { title } });
}

// Deletes a Kanban column (team-level or organization-level).
export async function deleteBoardColumn(columnId) {
  if (USE_MOCK) return organizationAdapter.deleteBoardColumn(columnId);
  return request(`/columns/${encodeURIComponent(columnId)}`, { method: "DELETE" });
}

// Lists comments attached to a task.
export async function listTaskComments(taskId) {
  if (USE_MOCK) return organizationAdapter.listTaskComments(taskId);
  return request(`/tasks/${encodeURIComponent(taskId)}/comments`);
}

// Posts a new comment on a task.
export async function addTaskComment({ taskId, body }) {
  if (USE_MOCK) return organizationAdapter.addTaskComment({ taskId, body });
  return request(`/tasks/${encodeURIComponent(taskId)}/comments`, { method: "POST", body: { body } });
}
