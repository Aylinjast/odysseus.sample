// Backend contract (FastAPI):
//   GET    /organizations/:orgId/hierarchy          -> { organization, departments, teams, members }
//   PATCH  /organizations/:orgId                    -> organization
//   POST   /organizations/:orgId/departments        -> department
//   PATCH  /departments/:deptId                     -> department
//   DELETE /departments/:deptId                     -> 204
//   POST   /departments/:deptId/teams               -> team
//   PATCH  /teams/:teamId                           -> team
//   DELETE /teams/:teamId                           -> 204
//   PATCH  /organizations/:orgId/members/:userId    -> member
//   GET    /teams/:teamId/columns                   -> column[]
//   POST   /teams/:teamId/columns                   -> column
//   DELETE /columns/:columnId                       -> 204
//   GET    /tasks/:taskId/comments                  -> comment[]
//   POST   /tasks/:taskId/comments                  -> comment
import { USE_MOCK, request } from "./apiClient";
import * as organizationAdapter from "@/mocks/organizationAdapter";

export async function getHierarchy(orgId) {
  if (USE_MOCK) return organizationAdapter.getHierarchy(orgId);
  return request(`/organizations/${encodeURIComponent(orgId)}/hierarchy`);
}

export async function updateOrganization(orgId, patch) {
  if (USE_MOCK) return organizationAdapter.updateOrganization(orgId, patch);
  return request(`/organizations/${encodeURIComponent(orgId)}`, { method: "PATCH", body: patch });
}

export async function createDepartment({ orgId, name, description }) {
  if (USE_MOCK) return organizationAdapter.createDepartment({ orgId, name, description });
  return request(`/organizations/${encodeURIComponent(orgId)}/departments`, {
    method: "POST",
    body: { name, description },
  });
}

export async function updateDepartment(deptId, patch) {
  if (USE_MOCK) return organizationAdapter.updateDepartment(deptId, patch);
  return request(`/departments/${encodeURIComponent(deptId)}`, { method: "PATCH", body: patch });
}

export async function deleteDepartment(deptId) {
  if (USE_MOCK) return organizationAdapter.deleteDepartment(deptId);
  return request(`/departments/${encodeURIComponent(deptId)}`, { method: "DELETE" });
}

export async function createTeam({ orgId, departmentId, name, description }) {
  if (USE_MOCK) return organizationAdapter.createTeam({ orgId, departmentId, name, description });
  return request(`/departments/${encodeURIComponent(departmentId)}/teams`, {
    method: "POST",
    body: { name, description },
  });
}

export async function updateTeam(teamId, patch) {
  if (USE_MOCK) return organizationAdapter.updateTeam(teamId, patch);
  return request(`/teams/${encodeURIComponent(teamId)}`, { method: "PATCH", body: patch });
}

export async function deleteTeam(teamId) {
  if (USE_MOCK) return organizationAdapter.deleteTeam(teamId);
  return request(`/teams/${encodeURIComponent(teamId)}`, { method: "DELETE" });
}

export async function updateMemberRole({ orgId, userId, role }) {
  if (USE_MOCK) return organizationAdapter.updateMemberRole({ orgId, userId, role });
  return request(`/organizations/${encodeURIComponent(orgId)}/members/${encodeURIComponent(userId)}`, {
    method: "PATCH",
    body: { role },
  });
}

export async function listBoardColumns(teamId, locale = "fa") {
  if (USE_MOCK) return organizationAdapter.listBoardColumns(teamId, locale);
  return request(`/teams/${encodeURIComponent(teamId)}/columns`);
}

export async function createBoardColumn({ teamId, title }) {
  if (USE_MOCK) return organizationAdapter.createBoardColumn({ teamId, title });
  return request(`/teams/${encodeURIComponent(teamId)}/columns`, { method: "POST", body: { title } });
}

export async function deleteBoardColumn(columnId) {
  if (USE_MOCK) return organizationAdapter.deleteBoardColumn(columnId);
  return request(`/columns/${encodeURIComponent(columnId)}`, { method: "DELETE" });
}

export async function listTaskComments(taskId) {
  if (USE_MOCK) return organizationAdapter.listTaskComments(taskId);
  return request(`/tasks/${encodeURIComponent(taskId)}/comments`);
}

export async function addTaskComment({ taskId, body }) {
  if (USE_MOCK) return organizationAdapter.addTaskComment({ taskId, body });
  return request(`/tasks/${encodeURIComponent(taskId)}/comments`, { method: "POST", body: { body } });
}
