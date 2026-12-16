export const TASK_PRIORITIES = ["low", "medium", "high", "urgent"];
export const TASK_STATUSES = ["todo", "inProgress", "inReview", "done"];

export const WORKSPACE_TYPES = Object.freeze({
  PERSONAL: "personal",
  ORGANIZATION: "organization",
});

export const PERSONAL_WORKSPACE_ID = "personal";

export const ROLES = Object.freeze({
  PERSONAL_OWNER: "personal",
  ORG_OWNER: "owner",
  ORG_MANAGER: "manager",
  DEPARTMENT_MANAGER: "departmentManager",
  TEAM_MANAGER: "teamManager",
  EMPLOYEE: "employee",
});

export const THEMES = ["light", "dark"];
export const DEFAULT_THEME = "light";
