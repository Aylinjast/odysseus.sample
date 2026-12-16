import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createMockStorage } from './helpers/mock-storage.js';
import { STORE_KEY, CURRENT_SCHEMA_VERSION } from '../src/core/store.js';
import {
  LEGACY_KEY_V1,
  LEGACY_KEY_V3,
  MIGRATION_BACKUP_KEY,
  inspectLegacyStorage,
  runMigration,
  rollbackMigration,
} from '../src/core/migration.js';

function createRealV1Fixture() {
  return {
    isAuthenticated: true,
    currentScreen: 'dashboard',
    theme: 'light',
    isPersonalWorkspace: false,
    welcomeStarred: true,
    aiFabPos: null,
    user: {
      id: 'u-1',
      name: 'Aylin',
      email: 'aylin@odysseus.ir',
      role: 'مدیر پروژه',
      department: 'تیم فنی و مهندسی',
      knowledgeLevel: 'Senior / ارشد',
      availableHours: 7,
      skills: ['Python', 'FastAPI'],
      goals: 'تحویل نسخه اول',
    },
    organization: {
      name: 'سازمان فناوری اودیسئوس',
      goal: 'هوشمندسازی عملیات',
      categories: ['توسعه محصول'],
    },
    departments: [
      { id: 'dept-tech', name: 'تیم فنی و مهندسی', head: 'Aylin', membersCount: 6 },
    ],
    roles: [
      { id: 'role-owner', title: 'مالک (Owner)', permissions: ['create_project'] },
    ],
    activeProjectId: 'proj-1',
    projects: [
      { id: 'proj-1', title: 'پلتفرم جامع اودیسئوس (Core)', scope: 'public', department: 'تیم فنی و مهندسی', goal: 'هسته', badge: 'فنی' },
      { id: 'proj-3', title: 'مطالعه آلمانی', scope: 'personal', department: 'شخصی', goal: 'تمرین', badge: 'خصوصی' },
    ],
    notifications: [{ id: 'n-1', text: 'خوش آمدید', time: '۱۰ دقیقه پیش' }],
    timeline: [{ time: 'امروز', actor: 'Aylin', action: 'ورود' }],
    aiAgentRuns: [{ id: 'ai-101', confidence: 94 }],
  };
}

function createRealV3Fixture({ activeProjectId = 'proj-1', userEmail = 'aylin@odysseus.ir' } = {}) {
  return {
    theme: 'dark',
    user: { name: 'Aylin', email: userEmail },
    activeProjectId,
    projects: [{ id: 'proj-1', title: 'پروژه Odysseus', org: 'سازمان فناوری ادیسه' }],
    activeSheetId: 'sheet-1',
    activeChatId: 'chat-1',
    chatAutoCounter: 1,
    selectedTeamId: 'team-admin',
    aiFabPos: { left: 40, top: 80 },
    sheets: [
      {
        id: 'sheet-1',
        title: 'صفحه پیشفرض',
        lists: [
          {
            id: 'list-1',
            title: 'بک‌اند',
            sections: {
              todo: [
                {
                  id: 't-1',
                  title: 'طراحی API',
                  description: 'توضیحات',
                  creator: 'Aylin',
                  createdAt: '۲۲ آبان ۱۴۰۵ - ۱۲:۳۰',
                  labelColor: '#7bb661',
                  dueDate: '۱۴ آذر', // yearless legacy Persian date
                  timeLogged: '۰۱:۳۰:۰۰',
                  files: [{ name: 'spec.pdf', size: '120 KB' }],
                  checklist: [{ text: 'مورد ۱', done: true }],
                  comments: [{ author: 'Aylin', text: 'شروع شد', date: 'اکنون' }],
                },
              ],
              doing: [
                {
                  id: 't-2',
                  title: 'اتصال دیتابیس',
                  description: '',
                  creator: 'Aylin',
                  createdAt: '۲۲ آبان ۱۴۰۵ - ۱۲:۳۰',
                  labelColor: '',
                  dueDate: '2026-12-20', // valid ISO
                  timeLogged: '00:45:00',
                  files: [],
                  checklist: [],
                  comments: [],
                },
              ],
              done: [],
            },
          },
        ],
      },
    ],
    chats: [{ id: 'chat-1', title: 'گفتگوی ۱', members: ['Aylin'], files: [], messages: [] }],
    workTimes: [{ taskTitle: 'طراحی API', description: 'کدنویسی', user: 'Aylin', duration: '01:30:00' }],
    teams: [
      { id: 'team-admin', title: 'مدیر', members: ['Aylin', 'آرمان محمدی'] },
      { id: 'team-sup', title: 'ناظر', members: ['نیکا رحیمی'] },
    ],
    allMembers: ['Aylin', 'آرمان محمدی', 'نیکا رحیمی'],
  };
}

describe('Dual-Source Migration, Conflict Policy, Quota & Rollback', () => {
  it('migrates both legacy sources without blind merging, preserves legacy teams[] as permissionGroups, and keeps legacy keys intact', () => {
    const v1Raw = JSON.stringify(createRealV1Fixture());
    const v3Raw = JSON.stringify(createRealV3Fixture({ userEmail: 'other@odysseus.ir' }));
    const storage = createMockStorage({
      initialEntries: { [LEGACY_KEY_V1]: v1Raw, [LEGACY_KEY_V3]: v3Raw },
    });

    const inspection = inspectLegacyStorage(storage);
    assert.equal(inspection.alreadyMigrated, false);
    assert.equal(inspection.sources.v3.hasValidActiveProject, true);
    assert.equal(inspection.sources.v3.incompleteDateCount, 1);

    const res = runMigration(storage, { now: '2026-12-08T08:00:00.000Z' });
    assert.equal(res.ok, true, JSON.stringify(res));
    assert.equal(res.status, 'MIGRATED');
    assert.equal(res.state.schemaVersion, CURRENT_SCHEMA_VERSION);

    // Original legacy keys must remain untouched
    assert.equal(storage.getItem(LEGACY_KEY_V1), v1Raw);
    assert.equal(storage.getItem(LEGACY_KEY_V3), v3Raw);
    assert.ok(storage.getItem(MIGRATION_BACKUP_KEY));

    // Zero blind merge on colliding project IDs ('proj-1')
    assert.equal(res.state.projects.length, 3);
    assert.equal(res.state.projects.some((p) => p.id === 'proj-v1-proj-1'), true);
    assert.equal(res.state.projects.some((p) => p.id === 'proj-v3-proj-1'), true);

    // Legacy v3 teams[] must NOT be converted into organizational teams[]
    assert.equal(res.state.teams.length, 0);
    assert.equal(res.state.legacyData.permissionGroups.length, 2);
    assert.equal(res.state.migrationReview.unmappedPermissionGroups.length, 2);

    // Conflicts recorded deterministically (user identity, project collision, theme preference)
    const conflictTypes = new Set(res.state.migrationReview.conflicts.map((c) => c.type));
    assert.equal(conflictTypes.has('USER_IDENTITY_CONFLICT'), true);
    assert.equal(conflictTypes.has('PROJECT_COLLISION'), true);
    assert.equal(conflictTypes.has('PREFERENCE_CONFLICT'), true);

    // Tasks mapped cleanly (doing -> in_progress, yearless date preserved for review, valid ISO preserved)
    const t1 = res.state.tasks.find((t) => t.id === 'task-v3-t-1');
    const t2 = res.state.tasks.find((t) => t.id === 'task-v3-t-2');
    assert.equal(t1.status, 'todo');
    assert.equal(t1.dueDate, null);
    assert.equal(t1.legacyDueDate.raw, '۱۴ آذر');
    assert.equal(t1.legacyDueDate.needsReview, true);
    assert.equal(t1.timeLoggedSeconds, 5400);
    assert.equal(t2.status, 'in_progress');
    assert.equal(t2.dueDate, '2026-12-20');
    assert.equal(res.state.migrationReview.incompleteDates.length, 1);
  });

  it('places v3 tasks into migrationReview.unassignedTasks when activeProjectId is missing or invalid (never random assignment)', () => {
    const v3Raw = JSON.stringify(createRealV3Fixture({ activeProjectId: 'proj-non-existent' }));
    const storage = createMockStorage({ initialEntries: { [LEGACY_KEY_V3]: v3Raw } });

    const res = runMigration(storage, { now: '2026-12-08T08:00:00.000Z' });
    assert.equal(res.ok, true);
    assert.equal(res.state.tasks.length, 0);
    assert.equal(res.state.migrationReview.unassignedTasks.length, 2);
    assert.equal(
      res.state.migrationReview.unassignedTasks[0].reason,
      'MISSING_OR_INVALID_ACTIVE_PROJECT',
    );
    assert.equal(
      res.state.migrationReview.conflicts.some((c) => c.type === 'ORPHAN_TASKS_DETECTED'),
      true,
    );
  });

  it('handles LocalStorage QuotaExceededError cleanly without partial overwrite of legacy data', () => {
    const v3Raw = JSON.stringify(createRealV3Fixture());
    const storage = createMockStorage({
      initialEntries: { [LEGACY_KEY_V3]: v3Raw },
      maxChars: LEGACY_KEY_V3.length + v3Raw.length + 50, // too small for backup/new store
    });

    const res = runMigration(storage, { now: '2026-12-08T08:00:00.000Z' });
    assert.equal(res.ok, false);
    assert.equal(res.errorCode, 'QUOTA_EXCEEDED');
    assert.equal(res.recoverable, true);
    assert.equal(typeof res.exportableBackup, 'string');
    assert.equal(storage.getItem(STORE_KEY), null);
    assert.equal(storage.getItem(LEGACY_KEY_V3), v3Raw);
  });

  it('performs full verified rollback restoring exact legacy payloads and removing new store', () => {
    const v1Raw = JSON.stringify(createRealV1Fixture());
    const v3Raw = JSON.stringify(createRealV3Fixture());
    const storage = createMockStorage({
      initialEntries: { [LEGACY_KEY_V1]: v1Raw, [LEGACY_KEY_V3]: v3Raw },
    });

    const mig = runMigration(storage, { now: '2026-12-08T08:00:00.000Z' });
    assert.equal(mig.ok, true);
    assert.ok(storage.getItem(STORE_KEY));

    const rb = rollbackMigration(storage);
    assert.equal(rb.ok, true);
    assert.equal(storage.getItem(STORE_KEY), null);
    assert.equal(storage.getItem(LEGACY_KEY_V1), v1Raw);
    assert.equal(storage.getItem(LEGACY_KEY_V3), v3Raw);
  });
});