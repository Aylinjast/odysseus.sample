import { ApiError } from "@/services/apiError";
import { PERSONAL_WORKSPACE_ID } from "@/models/constants";
import { createId } from "@/utils/id";
import { delay, mutateDb, readDb, requireSessionUserId } from "./mockDb";

function withCounts(project, tasks) {
  const linked = tasks.filter((t) => t.projectId === project.id);
  const doneTasks = linked.filter((t) => t.status === "done").length;
  const totalTasks = linked.length;
  const progress = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;
  return { ...project, totalTasks, doneTasks, progress };
}

// Lists projects scoped to the active workspace with computed task progress.
export async function listProjects({ workspaceId = PERSONAL_WORKSPACE_ID }) {
  await delay();
  const userId = requireSessionUserId();
  const db = readDb();
  const filtered = db.projects.filter((p) =>
    workspaceId === PERSONAL_WORKSPACE_ID
      ? p.workspaceId === PERSONAL_WORKSPACE_ID && p.createdBy === userId
      : p.workspaceId === workspaceId
  );
  return filtered.map((p) => withCounts(p, db.tasks));
}

// Creates a new project in the active workspace.
export async function createProject(values) {
  await delay();
  const userId = requireSessionUserId();
  if (!String(values?.name ?? "").trim()) {
    throw new ApiError("validation_error", "Project name is required", 422);
  }
  return mutateDb((db) => {
    const now = new Date().toISOString();
    const record = {
      id: createId("proj"),
      workspaceId: values.workspaceId || PERSONAL_WORKSPACE_ID,
      createdBy: userId,
      name: values.name.trim(),
      description: String(values.description ?? "").trim(),
      status: values.status || "active",
      dueDate: values.dueDate || null,
      departmentId: values.departmentId || null,
      teamId: values.teamId || null,
      createdAt: now,
      updatedAt: now,
    };
    db.projects.unshift(record);
    return withCounts(record, db.tasks);
  });
}

// Updates an existing project's metadata.
export async function updateProject(projectId, patch) {
  await delay();
  requireSessionUserId();
  return mutateDb((db) => {
    const target = db.projects.find((p) => p.id === projectId);
    if (!target) throw new ApiError("not_found", "Project not found", 404);
    ["name", "description", "status", "dueDate", "departmentId", "teamId"].forEach((key) => {
      if (key in patch) target[key] = typeof patch[key] === "string" ? patch[key].trim() : patch[key];
    });
    target.updatedAt = new Date().toISOString();
    return withCounts(target, db.tasks);
  });
}

// Deletes a project and detaches its linked tasks cleanly.
export async function deleteProject(projectId) {
  await delay();
  requireSessionUserId();
  return mutateDb((db) => {
    db.projects = db.projects.filter((p) => p.id !== projectId);
    db.tasks.forEach((t) => {
      if (t.projectId === projectId) t.projectId = null;
    });
    return null;
  });
}
