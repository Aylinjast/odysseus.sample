import { nowUtcTimestamp } from '../utils/date-calendar.js';
import { PROJECT_SCOPES } from '../core/validators.js';

function makeId(prefix) {
  return `${prefix}-${globalThis.crypto.randomUUID()}`;
}

export function listProjects(state, { scope = null, organizationId = undefined, departmentId = undefined, teamId = undefined } = {}) {
  const projectTeams = state.projectTeams || [];
  return structuredClone(
    (state.projects || []).filter((p) => {
      if (scope !== null && p.scope !== scope) return false;
      if (organizationId !== undefined && p.organizationId !== organizationId) return false;
      if (departmentId !== undefined && p.departmentId !== departmentId) return false;
      if (teamId !== undefined) {
        if (teamId === null) {
          const hasJunction = projectTeams.some((pt) => pt.projectId === p.id);
          if (p.teamId !== null || hasJunction) return false;
        } else {
          const inJunction = projectTeams.some((pt) => pt.projectId === p.id && pt.teamId === teamId);
          if (p.teamId !== teamId && !inJunction) return false;
        }
      }
      return true;
    }),
  );
}

export function getProjectById(state, projectId) {
  const found = (state.projects || []).find((p) => p.id === projectId);
  return found ? structuredClone(found) : null;
}

export function getProjectTeamIds(state, projectId) {
  const proj = (state.projects || []).find((p) => p.id === projectId);
  if (!proj) return [];
  if (proj.teamId !== null) return [proj.teamId];
  return (state.projectTeams || [])
    .filter((pt) => pt.projectId === projectId)
    .map((pt) => pt.teamId);
}

export function getProjectDependencies(state, projectId) {
  const tasks = (state.tasks || []).filter((t) => t.projectId === projectId).map((t) => t.id);
  const projectTeams = (state.projectTeams || []).filter((pt) => pt.projectId === projectId).map((pt) => pt.id);
  return {
    tasks,
    projectTeams,
    totalCount: tasks.length + projectTeams.length,
  };
}

function validateSharedTeamInput(teamId, sharedTeamIds) {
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
      message: 'sharedTeamIds requires at least 2 distinct teams; use teamId for single-team projects',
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

export function createProject(
  store,
  {
    id = null,
    scope = 'scoped',
    ownerId = null,
    organizationId = null,
    departmentId = null,
    teamId = null,
    sharedTeamIds = [],
    title,
    goal = '',
    starred = false,
  },
  { now = nowUtcTimestamp() } = {},
) {
  if (typeof title !== 'string' || !title.trim()) {
    return { ok: false, errorCode: 'INVALID_TITLE', message: 'Project title is required' };
  }
  if (!PROJECT_SCOPES.includes(scope)) {
    return { ok: false, errorCode: 'INVALID_SCOPE', message: `Invalid project scope "${scope}"` };
  }

  const normalizedOrgId = organizationId ?? null;
  const normalizedDeptId = departmentId ?? null;
  const normalizedTeamId = teamId ?? null;

  const sharedCheck = validateSharedTeamInput(normalizedTeamId, sharedTeamIds);
  if (!sharedCheck.ok) return sharedCheck;

  const draft = store.getState();

  if (ownerId !== null && !draft.users.some((u) => u.id === ownerId)) {
    return { ok: false, errorCode: 'INVALID_OWNER', message: `Owner user "${ownerId}" does not exist` };
  }

  const projectId = id ?? makeId('proj');
  const project = {
    id: projectId,
    scope,
    ownerId,
    organizationId: normalizedOrgId,
    departmentId: normalizedDeptId,
    teamId: normalizedTeamId,
    title: title.trim(),
    goal: typeof goal === 'string' ? goal.trim() : '',
    starred: Boolean(starred),
    createdAt: now,
    updatedAt: now,
  };

  draft.projects.push(project);

  for (const tid of sharedTeamIds) {
    draft.projectTeams.push({
      id: makeId('pt'),
      projectId,
      teamId: tid,
      createdAt: now,
    });
  }

  // Complete ownership chain & P-1..P-5 validated atomically by store.save()
  const commit = store.save(draft);
  if (!commit.ok) return commit;
  return { ok: true, project: structuredClone(project), state: commit.state };
}

export function updateProject(store, projectId, patch, { now = nowUtcTimestamp() } = {}) {
  if (!patch || typeof patch !== 'object') {
    return { ok: false, errorCode: 'INVALID_PATCH', message: 'Patch must be an object' };
  }
  if (
    patch.scope !== undefined ||
    patch.organizationId !== undefined ||
    patch.departmentId !== undefined ||
    patch.teamId !== undefined ||
    patch.sharedTeamIds !== undefined
  ) {
    return {
      ok: false,
      errorCode: 'USE_UPDATE_PROJECT_RELATIONSHIPS',
      message: 'Use updateProjectRelationships() to modify project organizational or team links',
    };
  }

  const draft = store.getState();
  const project = draft.projects.find((p) => p.id === projectId);
  if (!project) {
    return { ok: false, errorCode: 'NOT_FOUND', message: `Project "${projectId}" not found` };
  }

  if (patch.title !== undefined) {
    if (typeof patch.title !== 'string' || !patch.title.trim()) {
      return { ok: false, errorCode: 'INVALID_TITLE', message: 'Project title must be non-empty' };
    }
    project.title = patch.title.trim();
  }
  if (patch.goal !== undefined) {
    project.goal = typeof patch.goal === 'string' ? patch.goal.trim() : '';
  }
  if (patch.starred !== undefined) {
    project.starred = Boolean(patch.starred);
  }

  project.updatedAt = now;

  const commit = store.save(draft);
  if (!commit.ok) return commit;
  return { ok: true, project: structuredClone(project), state: commit.state };
}

export function updateProjectRelationships(
  store,
  projectId,
  { scope, organizationId, departmentId, teamId, sharedTeamIds } = {},
  { now = nowUtcTimestamp() } = {},
) {
  const draft = store.getState();
  const project = draft.projects.find((p) => p.id === projectId);
  if (!project) {
    return { ok: false, errorCode: 'NOT_FOUND', message: `Project "${projectId}" not found` };
  }

  const nextScope = scope !== undefined ? scope : project.scope;
  const nextOrgId = organizationId !== undefined ? (organizationId ?? null) : project.organizationId;
  const nextDeptId = departmentId !== undefined ? (departmentId ?? null) : project.departmentId;

  const currentSharedIds = draft.projectTeams
    .filter((pt) => pt.projectId === projectId)
    .map((pt) => pt.teamId);

  let nextTeamId = teamId !== undefined ? (teamId ?? null) : project.teamId;
  let nextSharedTeamIds = sharedTeamIds !== undefined ? sharedTeamIds : currentSharedIds;

  // If caller explicitly sets single teamId without passing sharedTeamIds, clear junction rows
  if (teamId !== undefined && teamId !== null && sharedTeamIds === undefined) {
    nextSharedTeamIds = [];
  }
  // If caller explicitly passes >=2 sharedTeamIds without passing teamId, clear single teamId
  if (sharedTeamIds !== undefined && Array.isArray(sharedTeamIds) && sharedTeamIds.length >= 2 && teamId === undefined) {
    nextTeamId = null;
  }

  const sharedCheck = validateSharedTeamInput(nextTeamId, nextSharedTeamIds);
  if (!sharedCheck.ok) return sharedCheck;

  project.scope = nextScope;
  project.organizationId = nextOrgId;
  project.departmentId = nextDeptId;
  project.teamId = nextTeamId;
  project.updatedAt = now;

  draft.projectTeams = draft.projectTeams.filter((pt) => pt.projectId !== projectId);
  for (const tid of nextSharedTeamIds) {
    draft.projectTeams.push({
      id: makeId('pt'),
      projectId,
      teamId: tid,
      createdAt: now,
    });
  }

  // Validates both P-1..P-5 and existing child task compatibility (T-2, T-4) atomically
  const commit = store.save(draft);
  if (!commit.ok) return commit;
  return { ok: true, project: structuredClone(project), state: commit.state };
}

export function addTeamToProject(store, projectId, teamId, { now = nowUtcTimestamp() } = {}) {
  const draft = store.getState();
  const project = draft.projects.find((p) => p.id === projectId);
  if (!project) {
    return { ok: false, errorCode: 'NOT_FOUND', message: `Project "${projectId}" not found` };
  }
  if (project.scope === 'personal') {
    return {
      ok: false,
      errorCode: 'PERSONAL_PROJECT_CANNOT_HAVE_TEAMS',
      message: 'Cannot assign teams to a personal project',
    };
  }
  if (!draft.teams.some((t) => t.id === teamId)) {
    return { ok: false, errorCode: 'INVALID_TEAM', message: `Team "${teamId}" does not exist` };
  }

  const currentShared = draft.projectTeams.filter((pt) => pt.projectId === projectId);

  if (project.teamId === teamId || currentShared.some((pt) => pt.teamId === teamId)) {
    return {
      ok: false,
      errorCode: 'TEAM_ALREADY_ASSIGNED',
      message: `Team "${teamId}" is already assigned to project "${projectId}"`,
    };
  }

  if (project.teamId === null && currentShared.length === 0) {
    // 0 -> 1: single team uses teamId
    project.teamId = teamId;
  } else if (project.teamId !== null) {
    // 1 -> 2: atomically transition to projectTeams junction
    const existingTeamId = project.teamId;
    project.teamId = null;
    draft.projectTeams.push(
      { id: makeId('pt'), projectId, teamId: existingTeamId, createdAt: now },
      { id: makeId('pt'), projectId, teamId, createdAt: now },
    );
  } else {
    // N -> N + 1 (N >= 2)
    draft.projectTeams.push({ id: makeId('pt'), projectId, teamId, createdAt: now });
  }

  project.updatedAt = now;

  const commit = store.save(draft);
  if (!commit.ok) return commit;
  return {
    ok: true,
    project: structuredClone(project),
    teamIds: getProjectTeamIds(commit.state, projectId),
    state: commit.state,
  };
}

export function removeTeamFromProject(store, projectId, teamId, { now = nowUtcTimestamp() } = {}) {
  const draft = store.getState();
  const project = draft.projects.find((p) => p.id === projectId);
  if (!project) {
    return { ok: false, errorCode: 'NOT_FOUND', message: `Project "${projectId}" not found` };
  }

  const projectTasks = draft.tasks.filter((t) => t.projectId === projectId);
  const projectTaskIds = new Set(projectTasks.map((t) => t.id));
  const tasksUsingTeam = [
    ...projectTasks.filter((t) => t.teamId === teamId).map((t) => t.id),
    ...draft.taskTeams
      .filter((tt) => tt.teamId === teamId && projectTaskIds.has(tt.taskId))
      .map((tt) => tt.taskId),
  ];

  if (tasksUsingTeam.length > 0) {
    return {
      ok: false,
      errorCode: 'TEAM_IN_USE_BY_TASKS',
      message: `Cannot remove team "${teamId}" from project "${projectId}" while tasks reference it`,
      dependentTaskIds: [...new Set(tasksUsingTeam)],
    };
  }

  const currentShared = draft.projectTeams.filter((pt) => pt.projectId === projectId);

  if (project.teamId === teamId) {
    // 1 -> 0
    project.teamId = null;
  } else if (currentShared.some((pt) => pt.teamId === teamId)) {
    const remaining = currentShared.filter((pt) => pt.teamId !== teamId);
    if (remaining.length === 1) {
      // 2 -> 1: atomically transition from junction table to single project.teamId
      project.teamId = remaining[0].teamId;
      draft.projectTeams = draft.projectTeams.filter((pt) => pt.projectId !== projectId);
    } else {
      // N -> N - 1 (remaining >= 2)
      draft.projectTeams = draft.projectTeams.filter(
        (pt) => !(pt.projectId === projectId && pt.teamId === teamId),
      );
    }
  } else {
    return {
      ok: false,
      errorCode: 'TEAM_NOT_ASSIGNED',
      message: `Team "${teamId}" is not assigned to project "${projectId}"`,
    };
  }

  project.updatedAt = now;

  const commit = store.save(draft);
  if (!commit.ok) return commit;
  return {
    ok: true,
    project: structuredClone(project),
    teamIds: getProjectTeamIds(commit.state, projectId),
    state: commit.state,
  };
}

export function deleteProject(store, projectId) {
  const draft = store.getState();
  const idx = draft.projects.findIndex((p) => p.id === projectId);
  if (idx === -1) {
    return { ok: false, errorCode: 'NOT_FOUND', message: `Project "${projectId}" not found` };
  }

  const dependencies = getProjectDependencies(draft, projectId);
  if (dependencies.totalCount > 0) {
    return {
      ok: false,
      errorCode: 'HAS_DEPENDENCIES',
      message: `Cannot delete project "${projectId}" while tasks or shared team links exist`,
      dependencies,
    };
  }

  draft.projects.splice(idx, 1);

  const commit = store.save(draft);
  if (!commit.ok) return commit;
  return { ok: true, deletedId: projectId, state: commit.state };
}