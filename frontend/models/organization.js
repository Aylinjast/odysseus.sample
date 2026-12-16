import { createId } from "@/utils/id";

// Default workflow columns seeded for a new team board.
export const DEFAULT_BOARD_COLUMNS = Object.freeze([
  { key: "todo", titleFa: "در صف انجام", titleEn: "To Do" },
  { key: "inProgress", titleFa: "در حال انجام", titleEn: "In Progress" },
  { key: "inReview", titleFa: "در حال بررسی", titleEn: "In Review" },
  { key: "done", titleFa: "انجام شده", titleEn: "Done" },
]);

// Creates a normalized Department record linked to an organization by organizationId.
export function createDepartmentRecord({ id = createId("dept"), organizationId, name, description = "" }) {
  return {
    id,
    organizationId,
    name: String(name ?? "").trim(),
    description: String(description ?? "").trim(),
    createdAt: new Date().toISOString(),
  };
}

// Creates a normalized Team record linked to a department and organization.
export function createTeamRecord({ id = createId("team"), organizationId, departmentId, name, description = "" }) {
  return {
    id,
    organizationId,
    departmentId,
    name: String(name ?? "").trim(),
    description: String(description ?? "").trim(),
    createdAt: new Date().toISOString(),
  };
}

// Creates a custom or default Kanban column for a team board.
export function createBoardColumnRecord({ id = createId("col"), teamId, key = null, title, order = 0 }) {
  return {
    id,
    teamId,
    key,
    title: String(title ?? "").trim(),
    order,
  };
}

// Creates a subtask checklist item embedded inside a task.
export function createSubtaskRecord({ id = createId("sub"), title }) {
  return {
    id,
    title: String(title ?? "").trim(),
    completed: false,
  };
}

// Creates a task comment record authored by a workspace member.
export function createCommentRecord({ id = createId("cmt"), taskId, authorId, body }) {
  return {
    id,
    taskId,
    authorId,
    body: String(body ?? "").trim(),
    createdAt: new Date().toISOString(),
  };
}
