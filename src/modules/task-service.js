import { isValidIsoDate, nowUtcTimestamp } from '../utils/date-calendar.js';
import { STANDARD_TASK_STATUSES, SCOPE_TYPES } from '../core/validators.js';

function makeId(prefix) {
  return `${prefix}-${globalThis.crypto.randomUUID()}`;
}

function getSortedColumnTasks(tasks, projectId, status) {
  return tasks
    .filter((t) => t.projectId === projectId && t.status === status && !t.archived)
    .sort((a, b) => {
      const oa = Number.isInteger(a.order) && a.order >= 0 ? a.order : Number.MAX_SAFE_INTEGER;
      const ob = Number.isInteger(b.order) && b.order >= 0 ? b.order : Number.MAX_SAFE_INTEGER;
      if (oa !== ob) return oa - ob;
      const ca = String(a.createdAt || '');
      const cb = String(b.createdAt || '');
      if (ca !== cb) return ca.localeCompare(cb);
      return a.id.localeCompare(b.id);
    });
}

function normalizeColumnOrders(tasks, projectId, status) {
  const col = getSortedColumnTasks(tasks, projectId, status);
  col.forEach((t, idx) => {
    t.order = idx;
  });
  return col;
}

function ensureResolutionsBucket(draft) {
  if (!draft.migrationReview || typeof draft.migrationReview !== 'object') {
    draft.migrationReview = {
      conflicts: [],
      unmappedPermissionGroups: [],
      unassignedTasks: [],
      incompleteDates: [],
      resolutions: [],
    };
  }
  if (!Array.isArray(draft.migrationReview.resolutions)) {
    draft.migrationReview.resolutions = [];
  }
  return draft.migrationReview;
}

function validateSharedTaskTeamsInput(teamId, sharedTeamIds) {
  if (!Array.isArray(sharedTeamIds)) {
    return { ok: false, errorCode: 'INVALID_SHARED_TEAMS', message: 'sharedTeamIds must be an array' };
  }
  const unique = new Set(sharedTeamIds);
  if (unique.size !== sharedTeamIds.length) {
    return {
      ok: false,
      errorCode: 'DUPLICATE_SHARED_TEAM_ID',
      message: 'sharedTeamIds must not contain duplicate team IDs',
    };
  }
  if (sharedTeamIds.length === 1) {
    return {
      ok: false,
      errorCode: 'JUNCTION_MIN_TWO_TEAMS',
      message: 'taskTeams requires at least 2 distinct teams; use teamId for single-team tasks',
    };
  }
  if (sharedTeamIds.length >= 2 && teamId !== null) {
    return {
      ok: false,
      errorCode: 'BOTH_TEAM_ID_AND_JUNCTION',
      message: 'Cannot specify both teamId and sharedTeamIds',
    };
  }
  return { ok: true };
}

export function listProjectTasksByStatus(state, projectId, status) {
  if (!STANDARD_TASK_STATUSES.includes(status)) return [];
  return structuredClone(getSortedColumnTasks(state.tasks || [], projectId, status));
}

export function getTaskTeamIds(state, taskId) {
  const task = (state.tasks || []).find((t) => t.id === taskId);
  if (!task) return [];
  if (task.teamId !== null) return [task.teamId];
  return (state.taskTeams || []).filter((tt) => tt.taskId === taskId).map((tt) => tt.teamId);
}

export function createTask(
  store,
  {
    id = null,
    projectId,
    teamId = null,
    sharedTeamIds = [],
    title,
    description = '',
    status = 'todo',
    priority = 'medium',
    labelColor = '',
    assigneeId = null,
    creatorId = null,
    collaboratorIds = [],
    dueDate = null,
    order = null,
  },
  { now = nowUtcTimestamp() } = {},
) {
  if (typeof title !== 'string' || !title.trim()) {
    return { ok: false, errorCode: 'INVALID_TITLE', message: 'Task title is required' };
  }
  if (!STANDARD_TASK_STATUSES.includes(status)) {
    return {
      ok: false,
      errorCode: 'INVALID_STATUS',
      message: `Invalid task status "${status}". Allowed: ${STANDARD_TASK_STATUSES.join(', ')}`,
    };
  }
  if (dueDate !== null && !isValidIsoDate(dueDate)) {
    return {
      ok: false,
      errorCode: 'INVALID_DUE_DATE',
      message: `Invalid ISO date-only value "${dueDate}"`,
    };
  }
  if (order !== null && (!Number.isInteger(order) || order < 0)) {
    return { ok: false, errorCode: 'INVALID_ORDER_INDEX', message: 'order must be a non-negative integer or null' };
  }

  const normalizedTeamId = teamId ?? null;
  const sharedCheck = validateSharedTaskTeamsInput(normalizedTeamId, sharedTeamIds);
  if (!sharedCheck.ok) return sharedCheck;

  const draft = store.getState();
  const colBefore = getSortedColumnTasks(draft.tasks, projectId, status);
  const insertAt = order === null ? colBefore.length : Math.min(order, colBefore.length);

  const taskId = id ?? makeId('task');
  const task = {
    id: taskId,
    projectId,
    teamId: normalizedTeamId,
    title: title.trim(),
    description: typeof description === 'string' ? description : '',
    status,
    order: insertAt,
    priority,
    labelColor,
    assigneeId: assigneeId ?? null,
    creatorId: creatorId ?? null,
    collaboratorIds: Array.isArray(collaboratorIds) ? [...collaboratorIds] : [],
    dueDate,
    legacyDueDate: null,
    checklist: [],
    comments: [],
    files: [],
    timeLoggedSeconds: 0,
    archived: false,
    activityHistory: [],
    createdAt: now,
    updatedAt: now,
  };

  draft.tasks.push(task);
  for (const tid of sharedTeamIds) {
    draft.taskTeams.push({
      id: makeId('tt'),
      taskId,
      teamId: tid,
      assignedAt: now,
    });
  }

  // Deterministic order normalization inside target column
  const ordered = [...colBefore];
  ordered.splice(insertAt, 0, task);
  ordered.forEach((t, idx) => {
    t.order = idx;
  });

  const commit = store.save(draft);
  if (!commit.ok) return commit;
  return { ok: true, task: structuredClone(task), state: commit.state };
}

export function updateTask(store, taskId, patch, { now = nowUtcTimestamp() } = {}) {
  if (!patch || typeof patch !== 'object') {
    return { ok: false, errorCode: 'INVALID_PATCH', message: 'Patch must be an object' };
  }
  if (patch.status !== undefined || patch.order !== undefined) {
    return {
      ok: false,
      errorCode: 'USE_MOVE_TASK',
      message: 'Use moveTask() to change task status or column order',
    };
  }
  if (
    patch.projectId !== undefined ||
    patch.teamId !== undefined ||
    patch.sharedTeamIds !== undefined
  ) {
    return {
      ok: false,
      errorCode: 'USE_UPDATE_TASK_RELATIONSHIPS',
      message: 'Use updateTaskRelationships() to change project or team assignments',
    };
  }

  const draft = store.getState();
  const task = draft.tasks.find((t) => t.id === taskId);
  if (!task) {
    return { ok: false, errorCode: 'NOT_FOUND', message: `Task "${taskId}" not found` };
  }

  if (patch.title !== undefined) {
    if (typeof patch.title !== 'string' || !patch.title.trim()) {
      return { ok: false, errorCode: 'INVALID_TITLE', message: 'Task title must be non-empty' };
    }
    task.title = patch.title.trim();
  }
  if (patch.description !== undefined) task.description = String(patch.description);
  if (patch.priority !== undefined) task.priority = patch.priority;
  if (patch.labelColor !== undefined) task.labelColor = patch.labelColor;
  if (patch.assigneeId !== undefined) task.assigneeId = patch.assigneeId ?? null;
  if (patch.collaboratorIds !== undefined) {
    task.collaboratorIds = Array.isArray(patch.collaboratorIds) ? [...patch.collaboratorIds] : [];
  }
  if (patch.checklist !== undefined) task.checklist = structuredClone(patch.checklist);
  if (patch.comments !== undefined) task.comments = structuredClone(patch.comments);
  if (patch.files !== undefined) task.files = structuredClone(patch.files);
  if (patch.timeLoggedSeconds !== undefined) {
    if (typeof patch.timeLoggedSeconds !== 'number' || patch.timeLoggedSeconds < 0) {
      return { ok: false, errorCode: 'INVALID_TIME_LOGGED', message: 'timeLoggedSeconds must be >= 0' };
    }
    task.timeLoggedSeconds = patch.timeLoggedSeconds;
  }

  if (patch.dueDate !== undefined) {
    const nextDue = patch.dueDate ?? null;
    if (nextDue !== null && !isValidIsoDate(nextDue)) {
      return {
        ok: false,
        errorCode: 'INVALID_DUE_DATE',
        message: `Invalid ISO date-only value "${nextDue}"`,
      };
    }
    task.dueDate = nextDue;

    // Clean up legacy due-date review flag while preserving original raw value for auditability
    if (nextDue !== null && task.legacyDueDate && task.legacyDueDate.needsReview) {
      task.legacyDueDate = {
        ...task.legacyDueDate,
        needsReview: false,
        resolvedAt: now,
        resolvedIsoDate: nextDue,
      };
      const review = ensureResolutionsBucket(draft);
      const pendingEntries = (review.incompleteDates || []).filter((d) => d.taskId === task.id);
      review.incompleteDates = (review.incompleteDates || []).filter((d) => d.taskId !== task.id);
      for (const entry of pendingEntries) {
        review.resolutions.push({
          id: makeId('res'),
          type: 'INCOMPLETE_DATE_RESOLVED',
          taskId: task.id,
          originalRecord: structuredClone(entry),
          decision: { dueDate: nextDue },
          resolvedAt: now,
        });
      }
    }
  }

  if (patch.archived !== undefined) {
    const wasArchived = Boolean(task.archived);
    const nextArchived = Boolean(patch.archived);
    task.archived = nextArchived;
    if (wasArchived !== nextArchived) {
      normalizeColumnOrders(draft.tasks, task.projectId, task.status);
    }
  }

  task.updatedAt = now;

  const commit = store.save(draft);
  if (!commit.ok) return commit;
  return { ok: true, task: structuredClone(task), state: commit.state };
}

/**
 * Atomic, DOM-free, SortableJS-ready task movement (same-column reorder OR cross-column status move).
 * Normalizes both source and destination columns to contiguous 0..n-1 integers.
 */
export function moveTask(
  store,
  taskId,
  { toStatus, toIndex } = {},
  { now = nowUtcTimestamp() } = {},
) {
  if (!STANDARD_TASK_STATUSES.includes(toStatus)) {
    return {
      ok: false,
      errorCode: 'INVALID_STATUS',
      message: `Invalid destination status "${toStatus}". Allowed: ${STANDARD_TASK_STATUSES.join(', ')}`,
    };
  }
  if (toIndex !== undefined && (!Number.isInteger(toIndex) || toIndex < 0)) {
    return {
      ok: false,
      errorCode: 'INVALID_ORDER_INDEX',
      message: 'toIndex must be a non-negative integer',
    };
  }

  const draft = store.getState();
  const task = draft.tasks.find((t) => t.id === taskId);
  if (!task) {
    return { ok: false, errorCode: 'NOT_FOUND', message: `Task "${taskId}" not found` };
  }
  if (task.archived) {
    return { ok: false, errorCode: 'TASK_ARCHIVED', message: 'Cannot move an archived task on the active board' };
  }

  const fromStatus = task.status;
  const projectId = task.projectId;

  if (fromStatus === toStatus) {
    const col = getSortedColumnTasks(draft.tasks, projectId, fromStatus).filter((t) => t.id !== taskId);
    const insertAt = toIndex === undefined ? col.length : Math.min(toIndex, col.length);
    col.splice(insertAt, 0, task);
    col.forEach((t, idx) => {
      t.order = idx;
    });
  } else {
    const sourceCol = getSortedColumnTasks(draft.tasks, projectId, fromStatus).filter((t) => t.id !== taskId);
    sourceCol.forEach((t, idx) => {
      t.order = idx;
    });

    const destCol = getSortedColumnTasks(draft.tasks, projectId, toStatus);
    const insertAt = toIndex === undefined ? destCol.length : Math.min(toIndex, destCol.length);
    task.status = toStatus;
    destCol.splice(insertAt, 0, task);
    destCol.forEach((t, idx) => {
      t.order = idx;
    });
  }

  task.updatedAt = now;

  const commit = store.save(draft);
  if (!commit.ok) return commit;
  return {
    ok: true,
    task: structuredClone(task),
    sourceStatus: fromStatus,
    destinationStatus: toStatus,
    state: commit.state,
  };
}

export function updateTaskRelationships(
  store,
  taskId,
  { projectId, teamId, sharedTeamIds } = {},
  { now = nowUtcTimestamp() } = {},
) {
  const draft = store.getState();
  const task = draft.tasks.find((t) => t.id === taskId);
  if (!task) {
    return { ok: false, errorCode: 'NOT_FOUND', message: `Task "${taskId}" not found` };
  }

  const prevProjectId = task.projectId;
  const nextProjectId = projectId !== undefined ? projectId : task.projectId;

  const currentSharedIds = draft.taskTeams.filter((tt) => tt.taskId === taskId).map((tt) => tt.teamId);
  let nextTeamId = teamId !== undefined ? (teamId ?? null) : task.teamId;
  let nextSharedTeamIds = sharedTeamIds !== undefined ? sharedTeamIds : currentSharedIds;

  if (teamId !== undefined && teamId !== null && sharedTeamIds === undefined) {
    nextSharedTeamIds = [];
  }
  if (sharedTeamIds !== undefined && Array.isArray(sharedTeamIds) && sharedTeamIds.length >= 2 && teamId === undefined) {
    nextTeamId = null;
  }

  const sharedCheck = validateSharedTaskTeamsInput(nextTeamId, nextSharedTeamIds);
  if (!sharedCheck.ok) return sharedCheck;

  task.projectId = nextProjectId;
  task.teamId = nextTeamId;
  task.updatedAt = now;

  draft.taskTeams = draft.taskTeams.filter((tt) => tt.taskId !== taskId);
  for (const tid of nextSharedTeamIds) {
    draft.taskTeams.push({
      id: makeId('tt'),
      taskId,
      teamId: tid,
      assignedAt: now,
    });
  }

  if (prevProjectId !== nextProjectId && !task.archived) {
    normalizeColumnOrders(draft.tasks, prevProjectId, task.status);
    task.order = Number.MAX_SAFE_INTEGER;
    normalizeColumnOrders(draft.tasks, nextProjectId, task.status);
  }

  const commit = store.save(draft);
  if (!commit.ok) return commit;
  return { ok: true, task: structuredClone(task), state: commit.state };
}

export function addTeamToTask(store, taskId, teamId, { now = nowUtcTimestamp() } = {}) {
  const draft = store.getState();
  const task = draft.tasks.find((t) => t.id === taskId);
  if (!task) {
    return { ok: false, errorCode: 'NOT_FOUND', message: `Task "${taskId}" not found` };
  }
  if (!draft.teams.some((t) => t.id === teamId)) {
    return { ok: false, errorCode: 'INVALID_TEAM', message: `Team "${teamId}" does not exist` };
  }

  const currentShared = draft.taskTeams.filter((tt) => tt.taskId === taskId);
  if (task.teamId === teamId || currentShared.some((tt) => tt.teamId === teamId)) {
    return {
      ok: false,
      errorCode: 'TEAM_ALREADY_ASSIGNED',
      message: `Team "${teamId}" is already assigned to task "${taskId}"`,
    };
  }

  if (task.teamId === null && currentShared.length === 0) {
    // 0 -> 1
    task.teamId = teamId;
  } else if (task.teamId !== null) {
    // 1 -> 2: atomically transition to taskTeams junction
    const existingTeamId = task.teamId;
    task.teamId = null;
    draft.taskTeams.push(
      { id: makeId('tt'), taskId, teamId: existingTeamId, assignedAt: now },
      { id: makeId('tt'), taskId, teamId, assignedAt: now },
    );
  } else {
    // N -> N + 1
    draft.taskTeams.push({ id: makeId('tt'), taskId, teamId, assignedAt: now });
  }

  task.updatedAt = now;

  const commit = store.save(draft);
  if (!commit.ok) return commit;
  return {
    ok: true,
    task: structuredClone(task),
    teamIds: getTaskTeamIds(commit.state, taskId),
    state: commit.state,
  };
}

export function removeTeamFromTask(store, taskId, teamId, { now = nowUtcTimestamp() } = {}) {
  const draft = store.getState();
  const task = draft.tasks.find((t) => t.id === taskId);
  if (!task) {
    return { ok: false, errorCode: 'NOT_FOUND', message: `Task "${taskId}" not found` };
  }

  const currentShared = draft.taskTeams.filter((tt) => tt.taskId === taskId);

  if (task.teamId === teamId) {
    // 1 -> 0
    task.teamId = null;
  } else if (currentShared.some((tt) => tt.teamId === teamId)) {
    const remaining = currentShared.filter((tt) => tt.teamId !== teamId);
    if (remaining.length === 1) {
      // 2 -> 1: atomically transition from junction table to single task.teamId
      task.teamId = remaining[0].teamId;
      draft.taskTeams = draft.taskTeams.filter((tt) => tt.taskId !== taskId);
    } else {
      // N -> N - 1 (remaining >= 2)
      draft.taskTeams = draft.taskTeams.filter(
        (tt) => !(tt.taskId === taskId && tt.teamId === teamId),
      );
    }
  } else {
    return {
      ok: false,
      errorCode: 'TEAM_NOT_ASSIGNED',
      message: `Team "${teamId}" is not assigned to task "${taskId}"`,
    };
  }

  task.updatedAt = now;

  const commit = store.save(draft);
  if (!commit.ok) return commit;
  return {
    ok: true,
    task: structuredClone(task),
    teamIds: getTaskTeamIds(commit.state, taskId),
    state: commit.state,
  };
}

export function deleteTask(store, taskId) {
  const draft = store.getState();
  const idx = draft.tasks.findIndex((t) => t.id === taskId);
  if (idx === -1) {
    return { ok: false, errorCode: 'NOT_FOUND', message: `Task "${taskId}" not found` };
  }

  const [removed] = draft.tasks.splice(idx, 1);
  draft.taskTeams = draft.taskTeams.filter((tt) => tt.taskId !== taskId);
  if (!removed.archived) {
    normalizeColumnOrders(draft.tasks, removed.projectId, removed.status);
  }

  const commit = store.save(draft);
  if (!commit.ok) return commit;
  return { ok: true, deletedId: taskId, state: commit.state };
}

// ============================================================================
// Explicit Migration Review Resolution (Zero Guessing, Full Auditability)
// ============================================================================

export function resolveUnassignedTask(
  store,
  taskId,
  { action, targetProjectId = null, dueDate = undefined } = {},
  { now = nowUtcTimestamp() } = {},
) {
  if (!['assign_to_project', 'discard'].includes(action)) {
    return {
      ok: false,
      errorCode: 'INVALID_RESOLUTION_ACTION',
      message: 'action must be "assign_to_project" or "discard"',
    };
  }

  const draft = store.getState();
  const review = ensureResolutionsBucket(draft);
  const idx = (review.unassignedTasks || []).findIndex((t) => t.id === taskId);
  if (idx === -1) {
    return {
      ok: false,
      errorCode: 'NOT_FOUND',
      message: `Unassigned task "${taskId}" not found in migrationReview`,
    };
  }

  const originalSnapshot = structuredClone(review.unassignedTasks[idx]);

  if (action === 'assign_to_project') {
    if (typeof targetProjectId !== 'string' || !draft.projects.some((p) => p.id === targetProjectId)) {
      return {
        ok: false,
        errorCode: 'EXPLICIT_TARGET_PROJECT_REQUIRED',
        message: 'A valid existing targetProjectId is required to assign an unassigned task',
      };
    }

    const { reason: _discardedReason, ...taskFields } = structuredClone(originalSnapshot);
    const liveTask = {
      ...taskFields,
      projectId: targetProjectId,
      teamId: null,
      order: Number.MAX_SAFE_INTEGER,
      updatedAt: now,
    };

    if (dueDate !== undefined) {
      const nextDue = dueDate ?? null;
      if (nextDue !== null && !isValidIsoDate(nextDue)) {
        return {
          ok: false,
          errorCode: 'INVALID_DUE_DATE',
          message: `Invalid ISO date-only value "${nextDue}"`,
        };
      }
      liveTask.dueDate = nextDue;
      if (nextDue !== null && liveTask.legacyDueDate && liveTask.legacyDueDate.needsReview) {
        liveTask.legacyDueDate = {
          ...liveTask.legacyDueDate,
          needsReview: false,
          resolvedAt: now,
          resolvedIsoDate: nextDue,
        };
        review.incompleteDates = (review.incompleteDates || []).filter((d) => d.taskId !== taskId);
      }
    } else {
      // Never guess missing dates; update projectId reference on pending incompleteDates entry
      for (const entry of review.incompleteDates || []) {
        if (entry.taskId === taskId) {
          entry.projectId = targetProjectId;
        }
      }
    }

    draft.tasks.push(liveTask);
    normalizeColumnOrders(draft.tasks, targetProjectId, liveTask.status);
  } else {
    review.incompleteDates = (review.incompleteDates || []).filter((d) => d.taskId !== taskId);
  }

  review.unassignedTasks.splice(idx, 1);

  if (review.unassignedTasks.length === 0) {
    for (const conflict of review.conflicts || []) {
      if (conflict.type === 'ORPHAN_TASKS_DETECTED') {
        conflict.resolutionStatus = 'resolved';
        conflict.resolvedAt = now;
      }
    }
  }

  review.resolutions.push({
    id: makeId('res'),
    type: 'UNASSIGNED_TASK_RESOLVED',
    taskId,
    originalRecord: originalSnapshot,
    decision: { action, targetProjectId: action === 'assign_to_project' ? targetProjectId : null },
    resolvedAt: now,
  });

  const commit = store.save(draft);
  if (!commit.ok) return commit;
  return { ok: true, taskId, action, state: commit.state };
}

export function resolveUnmappedPermissionGroup(
  store,
  groupId,
  {
    action,
    scopeType = null,
    permissions = null,
    roleId = null,
    organizationId = null,
    departmentId = null,
    teamId = null,
    teamName = null,
  } = {},
  { now = nowUtcTimestamp() } = {},
) {
  if (!['map_to_role', 'map_to_team', 'keep_legacy_only'].includes(action)) {
    return {
      ok: false,
      errorCode: 'INVALID_RESOLUTION_ACTION',
      message: 'action must be "map_to_role", "map_to_team", or "keep_legacy_only"',
    };
  }

  const draft = store.getState();
  const review = ensureResolutionsBucket(draft);
  const idx = (review.unmappedPermissionGroups || []).findIndex((g) => g.id === groupId);
  if (idx === -1) {
    return {
      ok: false,
      errorCode: 'NOT_FOUND',
      message: `Unmapped permission group "${groupId}" not found in migrationReview`,
    };
  }

  const originalGroup = structuredClone(review.unmappedPermissionGroups[idx]);
  let createdEntityId = null;

  if (action === 'map_to_role') {
    if (!SCOPE_TYPES.includes(scopeType)) {
      return {
        ok: false,
        errorCode: 'EXPLICIT_SCOPE_TYPE_REQUIRED',
        message: 'scopeType ("organization", "department", or "team") must be explicitly provided',
      };
    }
    if (!Array.isArray(permissions)) {
      return {
        ok: false,
        errorCode: 'EXPLICIT_PERMISSIONS_REQUIRED',
        message: 'permissions array must be explicitly provided when mapping to a Role',
      };
    }
    createdEntityId = roleId ?? makeId('role');
    draft.roles.push({
      id: createdEntityId,
      name: originalGroup.title || createdEntityId,
      scopeType,
      permissions: [...permissions],
      isSystem: false,
      legacyOrigin: { sourceKey: originalGroup.sourceKey, originalGroupId: originalGroup.id },
      createdAt: now,
    });
  } else if (action === 'map_to_team') {
    const org = draft.organizations.find((o) => o.id === organizationId);
    const dept = draft.departments.find((d) => d.id === departmentId);
    if (!org || !dept || dept.organizationId !== org.id) {
      return {
        ok: false,
        errorCode: 'EXPLICIT_VALID_ORG_DEPT_REQUIRED',
        message: 'Valid matching organizationId and departmentId are required to map a group to a Team',
      };
    }
    createdEntityId = teamId ?? makeId('team');
    draft.teams.push({
      id: createdEntityId,
      organizationId: org.id,
      departmentId: dept.id,
      name: (typeof teamName === 'string' && teamName.trim()) ? teamName.trim() : originalGroup.title,
      leaderId: null,
      legacyOrigin: {
        sourceKey: originalGroup.sourceKey,
        originalGroupId: originalGroup.id,
        originalMembers: [...(originalGroup.members || [])],
      },
      createdAt: now,
      updatedAt: now,
    });
  }

  // Keep original record in legacyData.permissionGroups untouched; remove only from pending review
  review.unmappedPermissionGroups.splice(idx, 1);

  review.resolutions.push({
    id: makeId('res'),
    type: 'PERMISSION_GROUP_RESOLVED',
    groupId,
    originalRecord: originalGroup,
    decision: { action, createdEntityId },
    resolvedAt: now,
  });

  const commit = store.save(draft);
  if (!commit.ok) return commit;
  return { ok: true, groupId, action, createdEntityId, state: commit.state };
}