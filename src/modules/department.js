import { nowUtcTimestamp } from '../utils/date-calendar.js';

function makeId(prefix) {
  return `${prefix}-${globalThis.crypto.randomUUID()}`;
}

export function listDepartments(state, { organizationId = null } = {}) {
  const all = state.departments || [];
  const filtered = organizationId ? all.filter((d) => d.organizationId === organizationId) : all;
  return structuredClone(filtered);
}

export function getDepartmentById(state, deptId) {
  const found = (state.departments || []).find((d) => d.id === deptId);
  return found ? structuredClone(found) : null;
}

export function getDepartmentDependencies(state, deptId) {
  const teams = (state.teams || []).filter((t) => t.departmentId === deptId).map((t) => t.id);
  const projects = (state.projects || []).filter((p) => p.departmentId === deptId).map((p) => p.id);
  const memberships = (state.memberships || [])
    .filter((m) => m.scopeType === 'department' && m.scopeId === deptId)
    .map((m) => m.id);

  return {
    teams,
    projects,
    memberships,
    totalCount: teams.length + projects.length + memberships.length,
  };
}

export function createDepartment(
  store,
  { id = null, organizationId, name, template = null, managerId = null },
  { now = nowUtcTimestamp() } = {},
) {
  if (typeof name !== 'string' || !name.trim()) {
    return { ok: false, errorCode: 'INVALID_NAME', message: 'Department name is required' };
  }
  if (typeof organizationId !== 'string' || !organizationId.trim()) {
    return { ok: false, errorCode: 'INVALID_ORGANIZATION', message: 'organizationId is required' };
  }

  const draft = store.getState();

  if (!draft.organizations.some((o) => o.id === organizationId)) {
    return {
      ok: false,
      errorCode: 'INVALID_ORGANIZATION',
      message: `Organization "${organizationId}" does not exist`,
    };
  }
  if (managerId !== null && !draft.users.some((u) => u.id === managerId)) {
    return { ok: false, errorCode: 'INVALID_MANAGER', message: `Manager user "${managerId}" does not exist` };
  }

  const department = {
    id: id ?? makeId('dept'),
    organizationId,
    name: name.trim(),
    template: template ?? null,
    managerId,
    createdAt: now,
    updatedAt: now,
  };

  draft.departments.push(department);

  const commit = store.save(draft);
  if (!commit.ok) return commit;
  return { ok: true, department: structuredClone(department), state: commit.state };
}

export function updateDepartment(
  store,
  deptId,
  patch,
  { now = nowUtcTimestamp() } = {},
) {
  if (!patch || typeof patch !== 'object') {
    return { ok: false, errorCode: 'INVALID_PATCH', message: 'Patch must be an object' };
  }
  if (patch.organizationId !== undefined) {
    return {
      ok: false,
      errorCode: 'USE_EXPLICIT_REASSIGNMENT',
      message: 'Use reassignDepartmentOrganization() to move a department across organizations',
    };
  }

  const draft = store.getState();
  const dept = draft.departments.find((d) => d.id === deptId);
  if (!dept) {
    return { ok: false, errorCode: 'NOT_FOUND', message: `Department "${deptId}" not found` };
  }

  if (patch.name !== undefined) {
    if (typeof patch.name !== 'string' || !patch.name.trim()) {
      return { ok: false, errorCode: 'INVALID_NAME', message: 'Department name must be non-empty' };
    }
    dept.name = patch.name.trim();
  }
  if (patch.template !== undefined) {
    dept.template = patch.template ?? null;
  }
  if (patch.managerId !== undefined) {
    if (patch.managerId !== null && !draft.users.some((u) => u.id === patch.managerId)) {
      return {
        ok: false,
        errorCode: 'INVALID_MANAGER',
        message: `Manager user "${patch.managerId}" does not exist`,
      };
    }
    dept.managerId = patch.managerId;
  }

  dept.updatedAt = now;

  const commit = store.save(draft);
  if (!commit.ok) return commit;
  return { ok: true, department: structuredClone(dept), state: commit.state };
}

export function reassignDepartmentOrganization(
  store,
  deptId,
  targetOrganizationId,
  { now = nowUtcTimestamp() } = {},
) {
  const draft = store.getState();
  const dept = draft.departments.find((d) => d.id === deptId);
  if (!dept) {
    return { ok: false, errorCode: 'NOT_FOUND', message: `Department "${deptId}" not found` };
  }
  if (!draft.organizations.some((o) => o.id === targetOrganizationId)) {
    return {
      ok: false,
      errorCode: 'INVALID_ORGANIZATION',
      message: `Target organization "${targetOrganizationId}" does not exist`,
    };
  }
  if (dept.organizationId === targetOrganizationId) {
    return { ok: true, department: structuredClone(dept), state: draft };
  }

  // Reject cross-org move if dependent teams or projects would break ownership chain
  const dependentTeams = draft.teams.filter((t) => t.departmentId === deptId).map((t) => t.id);
  const dependentProjects = draft.projects.filter((p) => p.departmentId === deptId).map((p) => p.id);
  if (dependentTeams.length > 0 || dependentProjects.length > 0) {
    return {
      ok: false,
      errorCode: 'HAS_DEPENDENCIES',
      message: 'Cannot reassign department to another organization while teams or projects reference it',
      dependencies: { teams: dependentTeams, projects: dependentProjects },
    };
  }

  dept.organizationId = targetOrganizationId;
  dept.updatedAt = now;

  const commit = store.save(draft);
  if (!commit.ok) return commit;
  return { ok: true, department: structuredClone(dept), state: commit.state };
}

export function deleteDepartment(store, deptId) {
  const draft = store.getState();
  const idx = draft.departments.findIndex((d) => d.id === deptId);
  if (idx === -1) {
    return { ok: false, errorCode: 'NOT_FOUND', message: `Department "${deptId}" not found` };
  }

  const dependencies = getDepartmentDependencies(draft, deptId);
  if (dependencies.totalCount > 0) {
    return {
      ok: false,
      errorCode: 'HAS_DEPENDENCIES',
      message: `Cannot delete department "${deptId}" while dependent records exist`,
      dependencies,
    };
  }

  draft.departments.splice(idx, 1);

  const commit = store.save(draft);
  if (!commit.ok) return commit;
  return { ok: true, deletedId: deptId, state: commit.state };
}