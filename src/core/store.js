import { nowUtcTimestamp } from '../utils/date-calendar.js';
import { SCHEMA_VERSION, validateState } from './validators.js';

export const STORE_KEY = 'odysseus_store';
export const CURRENT_SCHEMA_VERSION = SCHEMA_VERSION;

export function createEmptyState(now = nowUtcTimestamp()) {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    meta: {
      createdAt: now,
      updatedAt: now,
      migration: null,
    },
    users: [],
    roles: [],
    memberships: [],
    organizations: [],
    departments: [],
    teams: [],
    projects: [],
    projectTeams: [],
    tasks: [],
    taskTeams: [],
    userPreferences: {
      theme: 'light',
      calendarSystem: 'jalali',
      workspaceMode: 'organization',
      sidebarCollapsed: false,
      aiFabPos: null,
    },
    legacyData: {
      permissionGroups: [],
      chats: [],
      workTimes: [],
      notifications: [],
      timeline: [],
      aiAgentRuns: [],
      authSnapshot: null,
      allMembers: [],
      v1Roles: [],
    },
    migrationReview: {
      conflicts: [],
      unmappedPermissionGroups: [],
      unassignedTasks: [],
      incompleteDates: [],
    },
  };
}

export function isQuotaExceededError(err) {
  if (!err || typeof err !== 'object') return false;
  return (
    err.name === 'QuotaExceededError' ||
    err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    err.code === 22 ||
    err.code === 1014
  );
}

export function safeStorageWrite(storage, key, serializedValue) {
  if (!storage || typeof storage.setItem !== 'function') {
    return {
      ok: false,
      errorCode: 'STORAGE_UNAVAILABLE',
      error: new Error('Storage interface is unavailable'),
    };
  }
  try {
    storage.setItem(key, serializedValue);
    return { ok: true, errorCode: null, error: null };
  } catch (err) {
    if (isQuotaExceededError(err)) {
      return { ok: false, errorCode: 'QUOTA_EXCEEDED', error: err };
    }
    return { ok: false, errorCode: 'STORAGE_ERROR', error: err };
  }
}

export function createStore({ storage = globalThis.localStorage, initialState = null } = {}) {
  let currentState = initialState ? structuredClone(initialState) : createEmptyState();
  const listeners = new Set();

  function load() {
    if (!storage || typeof storage.getItem !== 'function') {
      return { ok: false, errorCode: 'STORAGE_UNAVAILABLE', state: currentState };
    }

    const raw = storage.getItem(STORE_KEY);
    if (raw === null) {
      return { ok: true, empty: true, state: structuredClone(currentState) };
    }

    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      return { ok: false, errorCode: 'CORRUPTED_JSON', error: err, state: null };
    }

    const validation = validateState(parsed);
    if (!validation.valid) {
      return {
        ok: false,
        errorCode: 'VALIDATION_FAILED',
        errors: validation.errors,
        state: null,
      };
    }

    currentState = parsed;
    return { ok: true, empty: false, state: structuredClone(currentState) };
  }

  function save(nextState) {
    const candidate = structuredClone(nextState);
    candidate.meta = {
      ...(candidate.meta || {}),
      createdAt: candidate.meta?.createdAt || nowUtcTimestamp(),
      updatedAt: nowUtcTimestamp(),
    };

    const validation = validateState(candidate);
    if (!validation.valid) {
      return {
        ok: false,
        errorCode: 'VALIDATION_FAILED',
        errors: validation.errors,
      };
    }

    const serialized = JSON.stringify(candidate);
    const writeResult = safeStorageWrite(storage, STORE_KEY, serialized);
    if (!writeResult.ok) {
      return writeResult;
    }

    currentState = candidate;
    for (const listener of listeners) {
      listener(structuredClone(currentState));
    }

    return { ok: true, errorCode: null, state: structuredClone(currentState) };
  }

  function getState() {
    return structuredClone(currentState);
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  return { getState, load, save, subscribe };
}