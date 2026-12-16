import { ApiError } from "@/services/apiError";
import { PERSONAL_WORKSPACE_ID, ROLES } from "@/models/constants";
import { EDITABLE_TASK_FIELDS, createTaskRecord, sortTasks, validateTaskValues } from "@/models/task";
import { delay, mutateDb, readDb, requireSessionUserId } from "./mockDb";

function getMembership(db, userId, workspaceId) {
  return db.memberships.find((item) => item.userId === userId && item.organizationId === workspaceId);
}

function assertWorkspaceAccess(db, userId, workspaceId) {
  if (workspaceId === PERSONAL_WORKSPACE_ID) return;
  if (!getMembership(db, userId, workspaceId)) {
    throw new ApiError("forbidden", "Not a member of this workspace", 403);
  }
}

function assertCanModify(db, userId, task) {
  assertWorkspaceAccess(db, userId, task.workspaceId);
  if (task.workspaceId === PERSONAL_WORKSPACE_ID && task.createdBy !== userId) {
    throw new ApiError("forbidden", "Not your task", 403);
  }
}

export async function listTasks({ workspaceId }) {
  await delay();
  const userId = requireSessionUserId();
  const db = readDb();
  assertWorkspaceAccess(db, userId, workspaceId);

  const tasks = db.tasks.filter((task) => {
    if (task.workspaceId !== workspaceId) return false;
    return workspaceId === PERSONAL_WORKSPACE_ID ? task.createdBy === userId : true;
  });
  return sortTasks(tasks);
}

export async function createTask(values) {
  await delay();
  const userId = requireSessionUserId();
  const errors = validateTaskValues(values);
  if (Object.keys(errors).length > 0) throw new ApiError("validation_error", "Invalid task", 422, errors);

  return mutateDb((db) => {
    assertWorkspaceAccess(db, userId, values.workspaceId);
    const task = createTaskRecord({ ...values, createdBy: userId });
    db.tasks.push(task);
    return task;
  });
}

export async function updateTask(taskId, patch) {
  await delay();
  const userId = requireSessionUserId();

  return mutateDb((db) => {
    const task = db.tasks.find((item) => item.id === taskId);
    if (!task) throw new ApiError("not_found", "Task not found", 404);
    assertCanModify(db, userId, task);

    const next = { ...task };
    EDITABLE_TASK_FIELDS.forEach((field) => {
      if (field in patch) next[field] = patch[field];
    });
    if (!next.dueDate) next.dueTime = null;

    const errors = validateTaskValues(next);
    if (Object.keys(errors).length > 0) throw new ApiError("validation_error", "Invalid task", 422, errors);

    Object.assign(task, { ...next, title: next.title.trim(), updatedAt: new Date().toISOString() });
    return { ...task };
  });
}

export async function deleteTask(taskId) {
  await delay();
  const userId = requireSessionUserId();

  return mutateDb((db) => {
    const index = db.tasks.findIndex((item) => item.id === taskId);
    if (index === -1) throw new ApiError("not_found", "Task not found", 404);
    const task = db.tasks[index];
    assertCanModify(db, userId, task);

    const membership = getMembership(db, userId, task.workspaceId);
    if (membership?.role === ROLES.EMPLOYEE && task.createdBy !== userId) {
      throw new ApiError("forbidden", "Employees can only delete their own tasks", 403);
    }

    db.tasks.splice(index, 1);
    return null;
  });
}
