import { USE_MOCK, request } from "./apiClient";
import * as taskAdapter from "@/mocks/taskAdapter";

export async function listTasks({ workspaceId }) {
  if (USE_MOCK) return taskAdapter.listTasks({ workspaceId });
  return request("/tasks", { query: { workspaceId } });
}

export async function createTask(values) {
  if (USE_MOCK) return taskAdapter.createTask(values);
  return request("/tasks", { method: "POST", body: values });
}

export async function updateTask(taskId, patch) {
  if (USE_MOCK) return taskAdapter.updateTask(taskId, patch);
  return request(`/tasks/${encodeURIComponent(taskId)}`, { method: "PATCH", body: patch });
}

export async function deleteTask(taskId) {
  if (USE_MOCK) return taskAdapter.deleteTask(taskId);
  return request(`/tasks/${encodeURIComponent(taskId)}`, { method: "DELETE" });
}
