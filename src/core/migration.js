import { isValidIsoDate, nowUtcTimestamp, toLatinDigits } from '../utils/date-calendar.js';
import { validateState } from './validators.js';
import {
  STORE_KEY,
  CURRENT_SCHEMA_VERSION,
  createEmptyState,
  safeStorageWrite,
} from './store.js';

export const LEGACY_KEY_V1 = 'odysseus_enterprise_spa_v1';
export const LEGACY_KEY_V3 = 'odysseus_green_gold_spa_v3';
export const MIGRATION_BACKUP_KEY = 'odysseus_migration_backup';
export const PRE_ROLLBACK_SNAPSHOT_KEY = 'odysseus_pre_rollback_snapshot';

const LEGACY_STATUS_MAP = Object.freeze({
  todo: 'todo',
  doing: 'in_progress',
  in_progress: 'in_progress',
  done: 'done',
});

export function fnv1a32(str) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function parseDurationToSeconds(durationStr) {
  if (typeof durationStr !== 'string' || !durationStr.trim()) return 0;
  const clean = toLatinDigits(durationStr).trim();
  const parts = clean.split(':').map((p) => Number(p));
  if (parts.some((n) => Number.isNaN(n) || n < 0)) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 3600 + parts[1] * 60;
  return 0;
}

function normalizeText(value) {
  return String(value ?? '').trim().toLowerCase();
}

function safeParseKey(storage, key) {
  const raw = storage.getItem(key);
  if (raw === null) return { exists: false, raw: null, parsed: null, parseError: null };
  try {
    return { exists: true, raw, parsed: JSON.parse(raw), parseError: null };
  } catch (err) {
    return { exists: true, raw, parsed: null, parseError: err.message };
  }
}

/**
 * Read-only inspection of actual runtime LocalStorage keys before any write.
 */
export function inspectLegacyStorage(storage) {
  const existingStore = safeParseKey(storage, STORE_KEY);
  const v1 = safeParseKey(storage, LEGACY_KEY_V1);
  const v3 = safeParseKey(storage, LEGACY_KEY_V3);
  const backup = safeParseKey(storage, MIGRATION_BACKUP_KEY);

  const report = {
    alreadyMigrated:
      existingStore.exists &&
      existingStore.parsed?.schemaVersion === CURRENT_SCHEMA_VERSION,
    hasBackup: backup.exists && !backup.parseError,
    sources: {
      v1: {
        exists: v1.exists,
        parseError: v1.parseError,
        projectCount: Array.isArray(v1.parsed?.projects) ? v1.parsed.projects.length : 0,
        departmentCount: Array.isArray(v1.parsed?.departments) ? v1.parsed.departments.length : 0,
      },
      v3: {
        exists: v3.exists,
        parseError: v3.parseError,
        projectCount: Array.isArray(v3.parsed?.projects) ? v3.parsed.projects.length : 0,
        sheetCount: Array.isArray(v3.parsed?.sheets) ? v3.parsed.sheets.length : 0,
        permissionGroupCount: Array.isArray(v3.parsed?.teams) ? v3.parsed.teams.length : 0,
        hasValidActiveProject: false,
        taskCount: 0,
        incompleteDateCount: 0,
      },
    },
    potentialConflicts: [],
  };

  if (v3.parsed) {
    const v3Projects = Array.isArray(v3.parsed.projects) ? v3.parsed.projects : [];
    const activeId = v3.parsed.activeProjectId;
    report.sources.v3.hasValidActiveProject =
      typeof activeId === 'string' &&
      activeId.trim().length > 0 &&
      v3Projects.some((p) => p && p.id === activeId);

    const sheets = Array.isArray(v3.parsed.sheets) ? v3.parsed.sheets : [];
    for (const sheet of sheets) {
      const lists = Array.isArray(sheet?.lists) ? sheet.lists : [];
      for (const list of lists) {
        const sections = list?.sections || {};
        for (const key of ['todo', 'doing', 'done']) {
          const tasks = Array.isArray(sections[key]) ? sections[key] : [];
          report.sources.v3.taskCount += tasks.length;
          for (const task of tasks) {
            if (task?.dueDate && !isValidIsoDate(task.dueDate)) {
              report.sources.v3.incompleteDateCount += 1;
            }
          }
        }
      }
    }
  }

  if (v1.parsed && v3.parsed) {
    if (
      normalizeText(v1.parsed.user?.name) !== normalizeText(v3.parsed.user?.name) ||
      normalizeText(v1.parsed.user?.email) !== normalizeText(v3.parsed.user?.email)
    ) {
      report.potentialConflicts.push('USER_IDENTITY_CONFLICT');
    }

    const v1ProjIds = new Set((v1.parsed.projects || []).map((p) => p?.id).filter(Boolean));
    const v3ProjIds = (v3.parsed.projects || []).map((p) => p?.id).filter(Boolean);
    if (v3ProjIds.some((id) => v1ProjIds.has(id))) {
      report.potentialConflicts.push('PROJECT_COLLISION');
    }

    if (v1.parsed.theme && v3.parsed.theme && v1.parsed.theme !== v3.parsed.theme) {
      report.potentialConflicts.push('PREFERENCE_CONFLICT');
    }
  }

  return report;
}

export function verifyBackupPayload(backupObj, expectedRawEntries = null) {
  if (!backupObj || typeof backupObj !== 'object' || backupObj.backupVersion !== 1) {
    return { valid: false, reason: 'INVALID_BACKUP_ENVELOPE' };
  }
  if (!backupObj.entries || typeof backupObj.entries !== 'object') {
    return { valid: false, reason: 'MISSING_BACKUP_ENTRIES' };
  }

  for (const [key, entry] of Object.entries(backupObj.entries)) {
    if (
      !entry ||
      typeof entry.raw !== 'string' ||
      typeof entry.length !== 'number' ||
      typeof entry.checksum !== 'string'
    ) {
      return { valid: false, reason: `MALFORMED_ENTRY:${key}` };
    }
    if (entry.raw.length !== entry.length) {
      return { valid: false, reason: `LENGTH_MISMATCH:${key}` };
    }
    if (fnv1a32(entry.raw) !== entry.checksum) {
      return { valid: false, reason: `CHECKSUM_MISMATCH:${key}` };
    }
    if (expectedRawEntries && expectedRawEntries[key] !== entry.raw) {
      return { valid: false, reason: `SOURCE_MISMATCH:${key}` };
    }
  }

  return { valid: true, reason: null };
}

function createAndVerifyBackup(storage, rawSources, now) {
  const entries = {};
  for (const [key, raw] of Object.entries(rawSources)) {
    if (typeof raw === 'string') {
      entries[key] = {
        raw,
        length: raw.length,
        checksum: fnv1a32(raw),
      };
    }
  }

  const backupPayload = {
    backupVersion: 1,
    createdAt: now,
    sourceKeys: Object.keys(entries),
    entries,
  };

  const serializedBackup = JSON.stringify(backupPayload);
  const writeRes = safeStorageWrite(storage, MIGRATION_BACKUP_KEY, serializedBackup);
  if (!writeRes.ok) {
    return {
      ok: false,
      errorCode: writeRes.errorCode,
      exportableBackup: serializedBackup,
      error: writeRes.error,
    };
  }

  // Mandatory read-back verification before any transformation commit
  const readBackRaw = storage.getItem(MIGRATION_BACKUP_KEY);
  if (readBackRaw === null) {
    return {
      ok: false,
      errorCode: 'BACKUP_VERIFICATION_FAILED',
      reason: 'BACKUP_NOT_FOUND_ON_READBACK',
      exportableBackup: serializedBackup,
    };
  }

  let parsedBack;
  try {
    parsedBack = JSON.parse(readBackRaw);
  } catch {
    return {
      ok: false,
      errorCode: 'BACKUP_VERIFICATION_FAILED',
      reason: 'BACKUP_CORRUPTED_ON_READBACK',
      exportableBackup: serializedBackup,
    };
  }

  const verified = verifyBackupPayload(parsedBack, rawSources);
  if (!verified.valid) {
    return {
      ok: false,
      errorCode: 'BACKUP_VERIFICATION_FAILED',
      reason: verified.reason,
      exportableBackup: serializedBackup,
    };
  }

  return { ok: true, backupPayload, serializedBackup };
}

function buildMigratedStateInMemory(v1Data, v3Data, now) {
  const state = createEmptyState(now);
  const sourceKeys = [];
  if (v1Data) sourceKeys.push(LEGACY_KEY_V1);
  if (v3Data) sourceKeys.push(LEGACY_KEY_V3);

  state.meta.migration = {
    migratedAt: now,
    sourceKeys,
    backupKey: MIGRATION_BACKUP_KEY,
  };

  // --------------------------------------------------------------------------
  // 1. Users (Zero Blind Merge)
  // --------------------------------------------------------------------------
  let primaryUserId = null;

  if (v1Data?.user && v3Data?.user) {
    const v1Id = `u-v1-${v1Data.user.id || 'primary'}`;
    const sameIdentity =
      normalizeText(v1Data.user.name) === normalizeText(v3Data.user.name) &&
      normalizeText(v1Data.user.email) === normalizeText(v3Data.user.email);

    state.users.push({
      id: v1Id,
      name: v1Data.user.name || 'User',
      email: v1Data.user.email || '',
      knowledgeLevel: v1Data.user.knowledgeLevel || null,
      availableHours: v1Data.user.availableHours ?? null,
      skills: Array.isArray(v1Data.user.skills) ? [...v1Data.user.skills] : [],
      goals: v1Data.user.goals || '',
      legacyOrigin: { sourceKey: LEGACY_KEY_V1, originalRole: v1Data.user.role || null },
    });
    primaryUserId = v1Id;

    if (!sameIdentity) {
      const v3Id = 'u-v3-primary';
      state.users.push({
        id: v3Id,
        name: v3Data.user.name || 'Workspace User',
        email: v3Data.user.email || '',
        knowledgeLevel: null,
        availableHours: null,
        skills: [],
        goals: '',
        legacyOrigin: { sourceKey: LEGACY_KEY_V3 },
      });

      state.migrationReview.conflicts.push({
        id: 'conflict-user-identity',
        type: 'USER_IDENTITY_CONFLICT',
        v1Value: { name: v1Data.user.name, email: v1Data.user.email },
        v3Value: { name: v3Data.user.name, email: v3Data.user.email },
        resolutionStatus: 'pending',
      });
    }
  } else if (v1Data?.user) {
    primaryUserId = `u-v1-${v1Data.user.id || 'primary'}`;
    state.users.push({
      id: primaryUserId,
      name: v1Data.user.name || 'User',
      email: v1Data.user.email || '',
      knowledgeLevel: v1Data.user.knowledgeLevel || null,
      availableHours: v1Data.user.availableHours ?? null,
      skills: Array.isArray(v1Data.user.skills) ? [...v1Data.user.skills] : [],
      goals: v1Data.user.goals || '',
      legacyOrigin: { sourceKey: LEGACY_KEY_V1, originalRole: v1Data.user.role || null },
    });
  } else if (v3Data?.user) {
    primaryUserId = 'u-v3-primary';
    state.users.push({
      id: primaryUserId,
      name: v3Data.user.name || 'Workspace User',
      email: v3Data.user.email || '',
      knowledgeLevel: null,
      availableHours: null,
      skills: [],
      goals: '',
      legacyOrigin: { sourceKey: LEGACY_KEY_V3 },
    });
  }

  // --------------------------------------------------------------------------
  // 2. Organizations & Departments (from v1 only; never fabricate placeholders)
  // --------------------------------------------------------------------------
  let v1OrgId = null;
  const v1DeptByName = new Map();

  if (v1Data?.organization && typeof v1Data.organization.name === 'string' && v1Data.organization.name.trim()) {
    v1OrgId = 'org-v1-primary';
    state.organizations.push({
      id: v1OrgId,
      name: v1Data.organization.name.trim(),
      goal: v1Data.organization.goal || '',
      categories: Array.isArray(v1Data.organization.categories)
        ? [...v1Data.organization.categories]
        : [],
      ownerId: primaryUserId,
      createdAt: now,
    });
  }

  if (Array.isArray(v1Data?.departments) && v1Data.departments.length > 0) {
    if (v1OrgId) {
      for (const dept of v1Data.departments) {
        if (!dept || typeof dept.name !== 'string' || !dept.name.trim()) continue;
        const deptId = `dept-v1-${dept.id || state.departments.length + 1}`;
        state.departments.push({
          id: deptId,
          organizationId: v1OrgId,
          name: dept.name.trim(),
          template: null,
          managerId: null,
          legacyMeta: { head: dept.head || null, membersCount: dept.membersCount ?? null },
          createdAt: now,
        });
        v1DeptByName.set(normalizeText(dept.name), deptId);
      }
    } else {
      state.migrationReview.conflicts.push({
        id: 'conflict-orphan-v1-departments',
        type: 'ORPHAN_DEPARTMENTS_WITHOUT_ORG',
        departments: structuredClone(v1Data.departments),
        resolutionStatus: 'pending',
      });
    }
  }

  // --------------------------------------------------------------------------
  // 3. Projects (Namespaced per source; Zero Blind Merge; Nullable FKs)
  // --------------------------------------------------------------------------
  const v1ProjectsRaw = Array.isArray(v1Data?.projects) ? v1Data.projects : [];
  const v3ProjectsRaw = Array.isArray(v3Data?.projects) ? v3Data.projects : [];

  const v1ProjectOrigIds = new Map();
  const v1ProjectTitles = new Map();

  for (const p of v1ProjectsRaw) {
    if (!p || !p.id) continue;
    const isPersonal = p.scope === 'personal';
    const matchedDeptId = !isPersonal ? v1DeptByName.get(normalizeText(p.department)) || null : null;
    const newId = `proj-v1-${p.id}`;

    state.projects.push({
      id: newId,
      scope: isPersonal ? 'personal' : 'scoped',
      ownerId: primaryUserId,
      organizationId: isPersonal ? null : v1OrgId,
      departmentId: isPersonal ? null : matchedDeptId,
      teamId: null,
      title: p.title || 'پروژه بدون عنوان',
      goal: p.goal || '',
      starred: false,
      legacyOrigin: {
        sourceKey: LEGACY_KEY_V1,
        originalId: p.id,
        originalDepartmentName: p.department || null,
        badge: p.badge || null,
      },
      createdAt: now,
    });

    v1ProjectOrigIds.set(p.id, newId);
    v1ProjectTitles.set(normalizeText(p.title), newId);
  }

  const v3ProjectIdMap = new Map();

  for (const p of v3ProjectsRaw) {
    if (!p || !p.id) continue;
    const newId = `proj-v3-${p.id}`;

    state.projects.push({
      id: newId,
      scope: 'scoped',
      ownerId: primaryUserId,
      organizationId: null,
      departmentId: null,
      teamId: null,
      title: p.title || 'پروژه بدون عنوان',
      goal: '',
      starred: false,
      legacyOrigin: {
        sourceKey: LEGACY_KEY_V3,
        originalId: p.id,
        originalOrgName: p.org || null,
      },
      createdAt: now,
    });

    v3ProjectIdMap.set(p.id, newId);

    const idCollision = v1ProjectOrigIds.get(p.id) || null;
    const titleCollision = v1ProjectTitles.get(normalizeText(p.title)) || null;
    if (idCollision || titleCollision) {
      state.migrationReview.conflicts.push({
        id: `conflict-project-${p.id}`,
        type: 'PROJECT_COLLISION',
        v1ProjectId: idCollision || titleCollision,
        v3ProjectId: newId,
        reason: idCollision ? 'DUPLICATE_ORIGINAL_ID' : 'DUPLICATE_TITLE',
        resolutionStatus: 'pending',
      });
    }
  }

  // --------------------------------------------------------------------------
  // 4. Legacy v3 teams[] -> Preserved as Permission Groups (NOT org Teams)
  // --------------------------------------------------------------------------
  if (Array.isArray(v3Data?.teams)) {
    for (const grp of v3Data.teams) {
      if (!grp) continue;
      const preserved = {
        id: grp.id || `perm-grp-${state.legacyData.permissionGroups.length + 1}`,
        title: grp.title || '',
        members: Array.isArray(grp.members) ? [...grp.members] : [],
        sourceKey: LEGACY_KEY_V3,
      };
      state.legacyData.permissionGroups.push(preserved);
      state.migrationReview.unmappedPermissionGroups.push({
        ...preserved,
        requiresExplicitMapping: true,
        mappingOptions: ['role_membership', 'organizational_team'],
      });
    }
  }

  // --------------------------------------------------------------------------
  // 5. Legacy v3 Tasks (Strict activeProjectId validation -> no random binding)
  // --------------------------------------------------------------------------
  const validV3ActiveProjectId =
    v3Data &&
    typeof v3Data.activeProjectId === 'string' &&
    v3ProjectIdMap.has(v3Data.activeProjectId)
      ? v3ProjectIdMap.get(v3Data.activeProjectId)
      : null;

  const orderByStatus = { todo: 0, in_progress: 0, done: 0 };
  const sheets = Array.isArray(v3Data?.sheets) ? v3Data.sheets : [];
  let taskCounter = 0;

  for (const sheet of sheets) {
    const lists = Array.isArray(sheet?.lists) ? sheet.lists : [];
    for (const list of lists) {
      const sections = list?.sections || {};
      for (const secKey of ['todo', 'doing', 'done']) {
        const mappedStatus = LEGACY_STATUS_MAP[secKey];
        const rawTasks = Array.isArray(sections[secKey]) ? sections[secKey] : [];

        for (const rawTask of rawTasks) {
          if (!rawTask) continue;
          taskCounter += 1;
          const taskId = rawTask.id ? `task-v3-${rawTask.id}` : `task-v3-auto-${taskCounter}`;

          const rawDue = typeof rawTask.dueDate === 'string' ? rawTask.dueDate.trim() : '';
          let dueDate = null;
          let legacyDueDate = null;

          if (rawDue) {
            if (isValidIsoDate(rawDue)) {
              dueDate = rawDue;
            } else {
              dueDate = null;
              legacyDueDate = {
                raw: rawDue,
                needsReview: true,
                source: LEGACY_KEY_V3,
              };
              state.migrationReview.incompleteDates.push({
                taskId,
                projectId: validV3ActiveProjectId,
                rawDueDate: rawDue,
                source: LEGACY_KEY_V3,
              });
            }
          }

          const taskRecord = {
            id: taskId,
            projectId: validV3ActiveProjectId,
            teamId: null,
            title: rawTask.title || 'تسک بدون عنوان',
            description: rawTask.description || '',
            status: mappedStatus,
            order: orderByStatus[mappedStatus],
            priority: rawTask.priority || 'medium',
            labelColor: rawTask.labelColor || '',
            assigneeId: null,
            creatorId: primaryUserId,
            collaboratorIds: [],
            dueDate,
            legacyDueDate,
            checklist: Array.isArray(rawTask.checklist) ? structuredClone(rawTask.checklist) : [],
            comments: Array.isArray(rawTask.comments) ? structuredClone(rawTask.comments) : [],
            files: Array.isArray(rawTask.files) ? structuredClone(rawTask.files) : [],
            timeLoggedSeconds: parseDurationToSeconds(rawTask.timeLogged),
            archived: false,
            activityHistory: [],
            legacySource: {
              sourceKey: LEGACY_KEY_V3,
              originalId: rawTask.id || null,
              sheetId: sheet.id || null,
              sheetTitle: sheet.title || null,
              listId: list.id || null,
              listTitle: list.title || null,
              originalCreator: rawTask.creator || null,
              originalCreatedAt: rawTask.createdAt || null,
            },
            createdAt: now,
          };

          orderByStatus[mappedStatus] += 1;

          if (validV3ActiveProjectId) {
            state.tasks.push(taskRecord);
          } else {
            state.migrationReview.unassignedTasks.push({
              ...taskRecord,
              reason: 'MISSING_OR_INVALID_ACTIVE_PROJECT',
            });
          }
        }
      }
    }
  }

  if (state.migrationReview.unassignedTasks.length > 0) {
    state.migrationReview.conflicts.push({
      id: 'conflict-orphan-v3-tasks',
      type: 'ORPHAN_TASKS_DETECTED',
      activeProjectIdRaw: v3Data?.activeProjectId ?? null,
      unassignedTaskCount: state.migrationReview.unassignedTasks.length,
      resolutionStatus: 'pending',
    });
  }

  // --------------------------------------------------------------------------
  // 6. Preserved Unrelated Features & Preferences (Deterministic Policy)
  // --------------------------------------------------------------------------
  const v1Theme = v1Data?.theme || null;
  const v3Theme = v3Data?.theme || null;
  state.userPreferences.theme = v3Theme || v1Theme || 'light';

  if (v1Theme && v3Theme && v1Theme !== v3Theme) {
    state.migrationReview.conflicts.push({
      id: 'conflict-pref-theme',
      type: 'PREFERENCE_CONFLICT',
      field: 'theme',
      selectedValue: v3Theme,
      v1Value: v1Theme,
      v3Value: v3Theme,
      resolutionStatus: 'resolved_by_precedence_v3',
    });
  }

  const v1Fab = v1Data?.aiFabPos ?? null;
  const v3Fab = v3Data?.aiFabPos ?? null;
  state.userPreferences.aiFabPos = v3Fab ?? v1Fab ?? null;
  if (v1Data) {
    state.userPreferences.workspaceMode = v1Data.isPersonalWorkspace ? 'personal' : 'organization';
  }

  state.legacyData.chats = Array.isArray(v3Data?.chats)
    ? v3Data.chats.map((c) => ({
        ...structuredClone(c),
        projectId: validV3ActiveProjectId,
        sourceKey: LEGACY_KEY_V3,
      }))
    : [];

  state.legacyData.workTimes = Array.isArray(v3Data?.workTimes)
    ? v3Data.workTimes.map((w) => ({
        ...structuredClone(w),
        projectId: validV3ActiveProjectId,
        durationSeconds: parseDurationToSeconds(w.duration),
        sourceKey: LEGACY_KEY_V3,
      }))
    : [];

  state.legacyData.notifications = Array.isArray(v1Data?.notifications)
    ? structuredClone(v1Data.notifications)
    : [];
  state.legacyData.timeline = Array.isArray(v1Data?.timeline)
    ? structuredClone(v1Data.timeline)
    : [];
  state.legacyData.aiAgentRuns = Array.isArray(v1Data?.aiAgentRuns)
    ? structuredClone(v1Data.aiAgentRuns)
    : [];
  state.legacyData.v1Roles = Array.isArray(v1Data?.roles)
    ? structuredClone(v1Data.roles)
    : [];
  state.legacyData.allMembers = Array.isArray(v3Data?.allMembers)
    ? [...v3Data.allMembers]
    : [];
  state.legacyData.authSnapshot = v1Data
    ? {
        isAuthenticated: Boolean(v1Data.isAuthenticated),
        currentScreen: v1Data.currentScreen || 'auth',
        welcomeStarred: Boolean(v1Data.welcomeStarred),
      }
    : null;

  return state;
}

/**
 * Atomic, non-destructive migration from legacy v1/v3 LocalStorage keys to `odysseus_store` (schemaVersion 1).
 */
export function runMigration(storage, { now = nowUtcTimestamp() } = {}) {
  const inspection = inspectLegacyStorage(storage);
  if (inspection.alreadyMigrated) {
    return { ok: true, status: 'ALREADY_MIGRATED', inspection };
  }

  const v1 = safeParseKey(storage, LEGACY_KEY_V1);
  const v3 = safeParseKey(storage, LEGACY_KEY_V3);

  if (!v1.exists && !v3.exists) {
    const fresh = createEmptyState(now);
    const writeRes = safeStorageWrite(storage, STORE_KEY, JSON.stringify(fresh));
    if (!writeRes.ok) {
      return { ok: false, errorCode: writeRes.errorCode, error: writeRes.error };
    }
    return { ok: true, status: 'INITIALIZED_EMPTY', state: fresh };
  }

  if (v1.parseError || v3.parseError) {
    return {
      ok: false,
      errorCode: 'CORRUPTED_LEGACY_SOURCE',
      details: { v1ParseError: v1.parseError, v3ParseError: v3.parseError },
    };
  }

  // Step 1: Backup & mandatory checksum verification
  const rawSources = {};
  if (v1.exists) rawSources[LEGACY_KEY_V1] = v1.raw;
  if (v3.exists) rawSources[LEGACY_KEY_V3] = v3.raw;

  const backupRes = createAndVerifyBackup(storage, rawSources, now);
  if (!backupRes.ok) {
    return {
      ok: false,
      errorCode: backupRes.errorCode,
      reason: backupRes.reason || null,
      recoverable: backupRes.errorCode === 'QUOTA_EXCEEDED',
      exportableBackup: backupRes.exportableBackup,
    };
  }

  // Step 2: Transform completely in memory
  const migratedState = buildMigratedStateInMemory(v1.parsed, v3.parsed, now);

  // Step 3: Validate domain integrity before writing
  const validation = validateState(migratedState);
  if (!validation.valid) {
    return {
      ok: false,
      errorCode: 'MIGRATED_STATE_INVALID',
      errors: validation.errors,
    };
  }

  // Step 4: Single atomic write of new store (legacy keys stay untouched)
  const serializedStore = JSON.stringify(migratedState);
  const commitRes = safeStorageWrite(storage, STORE_KEY, serializedStore);
  if (!commitRes.ok) {
    return {
      ok: false,
      errorCode: commitRes.errorCode,
      recoverable: commitRes.errorCode === 'QUOTA_EXCEEDED',
      exportableBackup: backupRes.serializedBackup,
    };
  }

  // Step 5: Verify committed store read-back
  const readBack = storage.getItem(STORE_KEY);
  if (readBack !== serializedStore) {
    return {
      ok: false,
      errorCode: 'STORE_COMMIT_VERIFICATION_FAILED',
      exportableBackup: backupRes.serializedBackup,
    };
  }

  return {
    ok: true,
    status: 'MIGRATED',
    state: migratedState,
    review: migratedState.migrationReview,
  };
}

/**
 * Atomic rollback: verifies backup integrity, restores legacy keys verbatim, and removes new store.
 */
export function rollbackMigration(storage) {
  const rawBackup = storage.getItem(MIGRATION_BACKUP_KEY);
  if (rawBackup === null) {
    return { ok: false, errorCode: 'BACKUP_NOT_FOUND' };
  }

  let backupObj;
  try {
    backupObj = JSON.parse(rawBackup);
  } catch {
    return { ok: false, errorCode: 'BACKUP_CORRUPTED' };
  }

  const verification = verifyBackupPayload(backupObj);
  if (!verification.valid) {
    return { ok: false, errorCode: 'BACKUP_INTEGRITY_FAILED', reason: verification.reason };
  }

  // Best-effort snapshot of current new store before removing it
  const currentStoreRaw = storage.getItem(STORE_KEY);
  if (currentStoreRaw !== null) {
    safeStorageWrite(storage, PRE_ROLLBACK_SNAPSHOT_KEY, currentStoreRaw);
  }

  const restoredKeys = [];
  for (const [key, entry] of Object.entries(backupObj.entries)) {
    const res = safeStorageWrite(storage, key, entry.raw);
    if (!res.ok) {
      return { ok: false, errorCode: res.errorCode, restoredKeys };
    }
    restoredKeys.push(key);
  }

  if (typeof storage.removeItem === 'function') {
    storage.removeItem(STORE_KEY);
  }

  return { ok: true, restoredKeys };
}