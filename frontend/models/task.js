import { isValidIso } from "@/utils/calendar";
import { createId } from "@/utils/id";
import { TASK_PRIORITIES, TASK_STATUSES } from "./constants";

export const EDITABLE_TASK_FIELDS = [
  "title",
  "description",
  "dueDate",
  "dueTime",
  "priority",
  "status",
  "projectId",
  "departmentId",
  "teamId",
  "assigneeId",
  "columnId",
  "subtasks",
];

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

// Creates a normalized task record supporting personal, project, and team Kanban tasks.
export function createTaskRecord({
  id = createId("task"),
  workspaceId,
  createdBy,
  title,
  description = "",
  dueDate = null,
  dueTime = null,
  priority = "medium",
  status = "todo",
  projectId = null,
  departmentId = null,
  teamId = null,
  assigneeId = null,
  columnId = null,
  subtasks = [],
}) {
  const now = new Date().toISOString();
  return {
    id,
    workspaceId,
    createdBy,
    title: title.trim(),
    description: description.trim(),
    dueDate: dueDate || null,
    dueTime: dueDate && dueTime ? dueTime : null,
    priority,
    status,
    projectId: projectId || null,
    departmentId,
    teamId,
    assigneeId,
    columnId: columnId || status,
    subtasks: Array.isArray(subtasks) ? subtasks : [],
    createdAt: now,
    updatedAt: now,
  };
}

// Validates core task fields and returns a map of field -> translation key.
export function validateTaskValues(values) {
  const errors = {};
  if (!String(values.title ?? "").trim()) errors.title = "validation.required";
  if (values.dueDate && !isValidIso(values.dueDate)) errors.dueDate = "common.errorGeneric";
  if (values.dueTime && !TIME_RE.test(values.dueTime)) errors.dueTime = "common.errorGeneric";
  if (values.priority && !TASK_PRIORITIES.includes(values.priority)) errors.priority = "common.errorGeneric";
  if (values.status && !TASK_STATUSES.includes(values.status)) errors.status = "common.errorGeneric";
  return errors;
}

// Sorts tasks chronologically by due date, time, then creation timestamp.
export function sortTasks(tasks) {
  return [...tasks].sort((a, b) => {
    if (a.dueDate !== b.dueDate) {
      if (!a.dueDate) return 1;
      if (!b.dueDate) return -1;
      return a.dueDate < b.dueDate ? -1 : 1;
    }
    const timeA = a.dueTime ?? "99:99";
    const timeB = b.dueTime ?? "99:99";
    if (timeA !== timeB) return timeA < timeB ? -1 : 1;
    return a.createdAt < b.createdAt ? -1 : 1;
  });
}
