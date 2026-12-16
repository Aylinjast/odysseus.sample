import { nowUtcTimestamp } from '../utils/date-calendar.js';
import { SCOPE_TYPES } from '../core/validators.js';

function makeId(prefix) {
  return `${prefix}-${globalThis.crypto.randomUUID()}`;
}

export function listTeams(state, { organizationId = null, departmentId = null } = {}) {
  return structuredClone(
    (state.teams || []).filter((t) => {
      if (organizationId && t.organizationId !== organizationId) return false;
      if (departmentId && t.departmentId !== departmentId) return false;
      return true;
    }),
  );
}

export function getTeamById(state, teamId) {
  const found = (state.teams || []).find((t) => t.id === teamId);
  return found ? structuredClone(found) : null;
}

export function getTeamDependencies(state, teamId) {
  const singleTeamProjects = (state.projects || []).filter((p) => p.teamId === teamId).map((p) => p.id);
  const sharedProjects = (state.projectTeams || []).filter((pt) => pt.teamId === teamId).map((pt) => pt.projectId);
  const singleTeamTasks = (state.tasks || []).filter((t) => t.teamId === teamId).map((t) => t.id);
  const sharedTasks = (state.taskTeams || []).filter((tt) => tt.teamId === teamId).map((tt) => tt.taskId);
  const memberships = (state.memberships || [])
    .filter((m) => m.scopeType === 'team' && m.scopeId === teamId)
    .map((m) => m.id);

  return {
    singleTeamProjects,
    sharedProjects,
    singleTeamTasks,
    sharedTasks,
    memberships,
    totalCount:
      singleTeamProjects.length +
      sharedProjects.length +
      singleTeamTasks.length +
      sharedTasks.length +
      memberships.length,
  };
}

export function createTeam(
  store,
  { id = null, organizationId, departmentId, name, leaderId = null },
  { now = nowUtcTimestamp() } = {},
) {
  if (typeof name !== 'string' || !name.trim()) {
    return { ok: false, errorCode: 'INVALID_NAME', message: 'Team name is required' };
  }

  const draft = store.getState();

  const org = draft.organizations.find((o) => o.id === organizationId);
  if (!org) {
    return {
      ok: false,
      errorCode: 'INVALID_ORGANIZATION',
      message: `Organization "${organizationId}" does not exist`,
    };
  }

  const dept = draft.departments.find((d) => d.id === departmentId);
  if (!dept) {
    return {
      ok: false,
      errorCode: 'INVALID_DEPARTMENT',
      message: `Department "${departmentId}" does not exist`,
    };
  }

  if (dept.organizationId !== org.id) {
    return {
      ok: false,
      errorCode: 'DEPT_ORG_MISMATCH',
      message: `Department "${dept.id}" does not belong to organization "${org.id}"`,
    };
  }

  if (leaderId !== null && !draft.users.some((u) => u.id === leaderId)) {
    return { ok: false, errorCode: 'INVALID_LEADER', message: `Leader user "${leaderId}" does not exist` };
  }

  const team = {
    id: id ?? makeId('team'),
    organizationId: org.id,
    departmentId: dept.id,
    name: name.trim(),
    leaderId,
    createdAt: now,
    updatedAt: now,
  };

  draft.teams.push(team);

  const commit = store.save(draft);
  if (!commit.ok) return commit;
  return { ok: true, team: structuredClone(team), state: commit.state };
}

export function updateTeam(store, teamId, patch, { now = nowUtcTimestamp() } = {}) {
  if (!patch || typeof patch !== 'object') {
    return { ok: false, errorCode: 'INVALID_PATCH', message: 'Patch must be an object' };
  }
  if (patch.departmentId !== undefined || patch.organizationId !== undefined) {
    return {
      ok: false,
      errorCode: 'USE_EXPLICIT_REASSIGNMENT',
      message: 'Use reassignTeamDepartment() to move a team to another department',
    };
  }

  const draft = store.getState();
  const team = draft.teams.find((t) => t.id === teamId);
  if (!team) {
    return { ok: false, errorCode: 'NOT_FOUND', message: `Team "${teamId}" not found` };
  }

  if (patch.name !== undefined) {
    if (typeof patch.name !== 'string' || !patch.name.trim()) {
      return { ok: false, errorCode: 'INVALID_NAME', message: 'Team name must be non-empty' };
    }
    team.name = patch.name.trim();
  }
  if (patch.leaderId !== undefined) {
    if (patch.leaderId !== null && !draft.users.some((u) => u.id === patch.leaderId)) {
      return {
        ok: false,
        errorCode: 'INVALID_LEADER',
        message: `Leader user "${patch.leaderId}" does not exist`,
      };
    }
    team.leaderId = patch.leaderId;
  }

  team.updatedAt = now;

  const commit = store.save(draft);
  if (!commit.ok) return commit;
  return { ok: true, team: structuredClone(team), state: commit.state };
}

export function reassignTeamDepartment(
  store,
  teamId,
  targetDepartmentId,
  { now = nowUtcTimestamp() } = {},
) {
  const draft = store.getState();
  const team = draft.teams.find((t) => t.id === teamId);
  if (!team) {
    return { ok: false, errorCode: 'NOT_FOUND', message: `Team "${teamId}" not found` };
  }

  const targetDept = draft.departments.find((d) => d.id === targetDepartmentId);
  if (!targetDept) {
    return {
      ok: false,
      errorCode: 'INVALID_DEPARTMENT',
      message: `Target department "${targetDepartmentId}" does not exist`,
    };
  }

  team.departmentId = targetDept.id;
  team.organizationId = targetDept.organizationId;
  team.updatedAt = now;

  // Full state validation inside store.save() atomically rejects if any project/task link becomes incompatible
  const commit = store.save(draft);
  if (!commit.ok) return commit;
  return { ok: true, team: structuredClone(team), state: commit.state };
}

export function deleteTeam(store, teamId) {
  const draft = store.getState();
  const idx = draft.teams.findIndex((t) => t.id === teamId);
  if (idx === -1) {
    return { ok: false, errorCode: 'NOT_FOUND', message: `Team "${teamId}" not found` };
  }

  const dependencies = getTeamDependencies(draft, teamId);
  if (dependencies.totalCount > 0) {
    return {
      ok: false,
      errorCode: 'HAS_DEPENDENCIES',
      message: `Cannot delete team "${teamId}" while dependent records exist`,
      dependencies,
    };
  }

  draft.teams.splice(idx, 1);

  const commit = store.save(draft);
  if (!commit.ok) return commit;
  return { ok: true, deletedId: teamId, state: commit.state };
}

// ============================================================================
// Scoped Membership Management (Decoupled from User Identity & Preferences)
// ============================================================================

export function assignMembership(
  store,
  { id = null, userId, roleId, scopeType, scopeId },
  { now = nowUtcTimestamp() } = {},
) {
  if (!SCOPE_TYPES.includes(scopeType)) {
    return { ok: false, errorCode: 'INVALID_SCOPE_TYPE', message: `Invalid scopeType "${scopeType}"` };
  }

  const draft = store.getState();

  if (!draft.users.some((u) => u.id === userId)) {
    return { ok: false, errorCode: 'INVALID_USER', message: `User "${userId}" does not exist` };
  }

  const role = draft.roles.find((r) => r.id === roleId);
  if (!role) {
    return { ok: false, errorCode: 'INVALID_ROLE', message: `Role "${roleId}" does not exist` };
  }

  if (role.scopeType !== scopeType) {
    return {
      ok: false,
      errorCode: 'SCOPE_TYPE_ROLE_MISMATCH',
      message: `Role "${roleId}" has scopeType "${role.scopeType}", expected "${scopeType}"`,
    };
  }

  const membership = {
    id: id ?? makeId('mem'),
    userId,
    roleId,
    scopeType,
    scopeId,
    joinedAt: now,
  };

  draft.memberships.push(membership);

  const commit = store.save(draft);
  if (!commit.ok) return commit;
  return { ok: true, membership: structuredClone(membership), state: commit.state };
}

export function updateMembershipRole(store, membershipId, newRoleId) {
  const draft = store.getState();
  const mem = draft.memberships.find((m) => m.id === membershipId);
  if (!mem) {
    return { ok: false, errorCode: 'NOT_FOUND', message: `Membership "${membershipId}" not found` };
  }

  const role = draft.roles.find((r) => r.id === newRoleId);
  if (!role) {
    return { ok: false, errorCode: 'INVALID_ROLE', message: `Role "${newRoleId}" does not exist` };
  }
  if (role.scopeType !== mem.scopeType) {
    return {
      ok: false,
      errorCode: 'SCOPE_TYPE_ROLE_MISMATCH',
      message: `Role "${newRoleId}" scopeType "${role.scopeType}" does not match membership scopeType "${mem.scopeType}"`,
    };
  }

  mem.roleId = newRoleId;

  const commit = store.save(draft);
  if (!commit.ok) return commit;
  return { ok: true, membership: structuredClone(mem), state: commit.state };
}

export function removeMembership(store, membershipId) {
  const draft = store.getState();
  const idx = draft.memberships.findIndex((m) => m.id === membershipId);
  if (idx === -1) {
    return { ok: false, errorCode: 'NOT_FOUND', message: `Membership "${membershipId}" not found` };
  }

  draft.memberships.splice(idx, 1);

  const commit = store.save(draft);
  if (!commit.ok) return commit;
  return { ok: true, deletedId: membershipId, state: commit.state };
}