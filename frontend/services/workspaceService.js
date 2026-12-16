import { USE_MOCK, request } from "./apiClient";
import * as workspaceAdapter from "@/mocks/workspaceAdapter";

export async function listWorkspaces() {
  if (USE_MOCK) return workspaceAdapter.listWorkspaces();
  return request("/workspaces");
}

export async function createOrganization({ name, description }) {
  if (USE_MOCK) return workspaceAdapter.createOrganization({ name, description });
  return request("/organizations", { method: "POST", body: { name, description } });
}

export async function joinOrganization({ code }) {
  if (USE_MOCK) return workspaceAdapter.joinOrganization({ code });
  return request("/organizations/join", { method: "POST", body: { code } });
}

export async function deleteOrganization(orgId) {
  if (USE_MOCK) return workspaceAdapter.deleteOrganization(orgId);
  return request(`/organizations/${encodeURIComponent(orgId)}`, { method: "DELETE" });
}
