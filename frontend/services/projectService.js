// Backend contract (FastAPI):
//   GET    /projects?workspace_id=... -> project[]
//   POST   /projects                  -> project
//   PATCH  /projects/:projectId       -> project
//   DELETE /projects/:projectId       -> 204
import { USE_MOCK, request } from "./apiClient";
import * as projectAdapter from "@/mocks/projectAdapter";

// Fetches all projects for the active workspace (tolerant to missing fields).
export async function listProjects({ workspaceId }) {
  if (USE_MOCK) return projectAdapter.listProjects({ workspaceId });
  const data = await request("/projects", { query: { workspaceId } });
  return Array.isArray(data) ? data : [];
}

// Creates a new project in the active workspace.
export async function createProject(values) {
  if (USE_MOCK) return projectAdapter.createProject(values);
  return request("/projects", { method: "POST", body: values });
}

// Updates project details or status.
export async function updateProject(projectId, patch) {
  if (USE_MOCK) return projectAdapter.updateProject(projectId, patch);
  return request(`/projects/${encodeURIComponent(projectId)}`, { method: "PATCH", body: patch });
}

// Removes a project while preserving its tasks.
export async function deleteProject(projectId) {
  if (USE_MOCK) return projectAdapter.deleteProject(projectId);
  return request(`/projects/${encodeURIComponent(projectId)}`, { method: "DELETE" });
}
