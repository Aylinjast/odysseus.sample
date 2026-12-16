import { nowUtcTimestamp } from '../utils/date-calendar.js';

function makeId(prefix) {
  return `${prefix}-${globalThis.crypto.randomUUID()}`;
}

export function listOrganizations(state) {
  return structuredClone(state.organizations || []);
}

export function getOrganizationById(state, orgId) {
  const found = (state.organizations || []).find((o) => o.id === orgId);
  return found ? structuredClone(found) : null;
}

export function getOrganizationDependencies(state, orgId) {
  const departments = (state.departments || []).filter((d) => d.organizationId === orgId).map((d) => d.id);
  const teams = (state.teams || []).filter((t) => t.organizationId === orgId).map((t) => t.id);
  const projects = (state.projects || []).filter((p) => p.organizationId === orgId).map((p) => p.id);
  const memberships = (state.memberships || [])
    .filter((m) => m.scopeType === 'organization' && m.scopeId === orgId)
    .map((m) => m.id);

  return {
    departments,
    teams,
    projects,
    memberships,
    totalCount: departments.length + teams.length + projects.length + memberships.length,
  };
}

export function createOrganization(
  store,
  { id = null, name, goal = '', ownerId = null, categories = [] },
  { now = nowUtcTimestamp() } = {},
) {
  if (typeof name !== 'string' || !name.trim()) {
    return { ok: false, errorCode: 'INVALID_NAME', message: 'Organization name is required' };
  }
  if (!Array.isArray(categories)) {
    return { ok: false, errorCode: 'INVALID_CATEGORIES', message: 'categories must be an array' };
  }

  const draft = store.getState();

  if (ownerId !== null && !draft.users.some((u) => u.id === ownerId)) {
    return { ok: false, errorCode: 'INVALID_OWNER', message: `Owner user "${ownerId}" does not exist` };
  }

  const orgId = id ?? makeId('org');
  const organization = {
    id: orgId,
    name: name.trim(),
    goal: typeof goal === 'string' ? goal.trim() : '',
    categories: [...categories],
    ownerId,
    createdAt: now,
    updatedAt: now,
  };

  draft.organizations.push(organization);

  const commit = store.save(draft);
  if (!commit.ok) return commit;
  return { ok: true, organization: structuredClone(organization), state: commit.state };
}

export function updateOrganization(
  store,
  orgId,
  patch,
  { now = nowUtcTimestamp() } = {},
) {
  if (!patch || typeof patch !== 'object') {
    return { ok: false, errorCode: 'INVALID_PATCH', message: 'Patch must be an object' };
  }

  const draft = store.getState();
  const org = draft.organizations.find((o) => o.id === orgId);
  if (!org) {
    return { ok: false, errorCode: 'NOT_FOUND', message: `Organization "${orgId}" not found` };
  }

  if (patch.name !== undefined) {
    if (typeof patch.name !== 'string' || !patch.name.trim()) {
      return { ok: false, errorCode: 'INVALID_NAME', message: 'Organization name must be non-empty' };
    }
    org.name = patch.name.trim();
  }
  if (patch.goal !== undefined) {
    org.goal = typeof patch.goal === 'string' ? patch.goal.trim() : '';
  }
  if (patch.categories !== undefined) {
    if (!Array.isArray(patch.categories)) {
      return { ok: false, errorCode: 'INVALID_CATEGORIES', message: 'categories must be an array' };
    }
    org.categories = [...patch.categories];
  }
  if (patch.ownerId !== undefined) {
    if (patch.ownerId !== null && !draft.users.some((u) => u.id === patch.ownerId)) {
      return { ok: false, errorCode: 'INVALID_OWNER', message: `Owner user "${patch.ownerId}" does not exist` };
    }
    org.ownerId = patch.ownerId;
  }

  org.updatedAt = now;

  const commit = store.save(draft);
  if (!commit.ok) return commit;
  return { ok: true, organization: structuredClone(org), state: commit.state };
}

export function deleteOrganization(store, orgId) {
  const draft = store.getState();
  const idx = draft.organizations.findIndex((o) => o.id === orgId);
  if (idx === -1) {
    return { ok: false, errorCode: 'NOT_FOUND', message: `Organization "${orgId}" not found` };
  }

  const dependencies = getOrganizationDependencies(draft, orgId);
  if (dependencies.totalCount > 0) {
    return {
      ok: false,
      errorCode: 'HAS_DEPENDENCIES',
      message: `Cannot delete organization "${orgId}" while dependent records exist`,
      dependencies,
    };
  }

  draft.organizations.splice(idx, 1);

  const commit = store.save(draft);
  if (!commit.ok) return commit;
  return { ok: true, deletedId: orgId, state: commit.state };
}