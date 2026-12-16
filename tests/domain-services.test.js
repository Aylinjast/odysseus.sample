import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createMockStorage } from './helpers/mock-storage.js';
import { STORE_KEY, createEmptyState, createStore } from '../src/core/store.js';
import { LEGACY_KEY_V3, runMigration } from '../src/core/migration.js';
import { createOrganization, deleteOrganization } from '../src/modules/organization.js';
import {
  createDepartment,
  reassignDepartmentOrganization,
  deleteDepartment,
} from '../src/modules/department.js';
import {
  createTeam,
  deleteTeam,
  assignMembership,
  updateMembershipRole,
  removeMembership,
} from '../src/modules/team.js';
import {
  createProject,
  addTeamToProject,
  removeTeamFromProject,
  updateProjectRelationships,
  deleteProject,
  getProjectTeamIds,
} from '../src/modules/project.js';
import {
  createTask,
  updateTask,
  moveTask,
  addTeamToTask,
  removeTeamFromTask,
  deleteTask,
  listProjectTasksByStatus,
  getTaskTeamIds,
  resolveUnassignedTask,
  resolveUnmappedPermissionGroup,
} from '../src/modules/task-service.js';

function createSeededStore({ maxChars = Infinity } = {}) {
  const now = '2026-12-08T08:00:00.000Z';
  const storage = createMockStorage({ maxChars });
  const initial = createEmptyState(now);
  initial.users.push({ id: 'u-1', name: 'Aylin', email: 'aylin@odysseus.ir' });
  initial.roles.push(
    { id: 'r-org', name: 'Org Admin', scopeType: 'organization', permissions: ['org.manage'] },
    { id: 'r-team-lead', name: 'Team Lead', scopeType: 'team', permissions: ['task.edit', 'task.delete'] },
    { id: 'r-team-member', name: 'Team Member', scopeType: 'team', permissions: ['task.edit'] },
  );
  const store = createStore({ storage, initialState: initial });
  assert.equal(store.save(initial).ok, true);
  return { store, storage, now };
}

describe('Domain Services: Hierarchy Validation & Safe Deletion', () => {
  it('rejects invalid cross-organization relationships and leaves store completely unchanged', () => {
    const { store, storage } = createSeededStore();

    const o1 = createOrganization(store, { id: 'org-1', name: 'Org 1', ownerId: 'u-1' });
    const o2 = createOrganization(store, { id: 'org-2', name: 'Org 2', ownerId: 'u-1' });
    const d1 = createDepartment(store, { id: 'dept-1', organizationId: 'org-1', name: 'Eng' });
    assert.equal(o1.ok && o2.ok && d1.ok, true);

    const rawBefore = storage.getItem(STORE_KEY);
    const stateBefore = store.getState();

    // Team points to org-2 but dept-1 (which belongs to org-1)
    const badTeam = createTeam(store, {
      id: 'team-bad',
      organizationId: 'org-2',
      departmentId: 'dept-1',
      name: 'Invalid Team',
    });
    assert.equal(badTeam.ok, false);
    assert.equal(badTeam.errorCode, 'DEPT_ORG_MISMATCH');

    // Store & raw storage must be identical to before failed operation
    assert.deepEqual(store.getState(), stateBefore);
    assert.equal(storage.getItem(STORE_KEY), rawBefore);
  });

  it('rejects deletion of Organization, Department, Team, and Project when dependent records exist', () => {
    const { store } = createSeededStore();

    assert.equal(createOrganization(store, { id: 'org-1', name: 'Org 1' }).ok, true);
    assert.equal(createDepartment(store, { id: 'dept-1', organizationId: 'org-1', name: 'Eng' }).ok, true);
    assert.equal(createTeam(store, { id: 'team-1', organizationId: 'org-1', departmentId: 'dept-1', name: 'Core' }).ok, true);
    assert.equal(
      assignMembership(store, {
        id: 'mem-1',
        userId: 'u-1',
        roleId: 'r-team-lead',
        scopeType: 'team',
        scopeId: 'team-1',
      }).ok,
      true,
    );
    assert.equal(
      createProject(store, {
        id: 'proj-1',
        organizationId: 'org-1',
        departmentId: 'dept-1',
        teamId: 'team-1',
        title: 'Core Project',
      }).ok,
      true,
    );
    assert.equal(
      createTask(store, { id: 'task-1', projectId: 'proj-1', teamId: 'team-1', title: 'T1' }).ok,
      true,
    );

    // Every deletion with dependencies must fail safely without silent cascade
    assert.equal(deleteOrganization(store, 'org-1').errorCode, 'HAS_DEPENDENCIES');
    assert.equal(deleteDepartment(store, 'dept-1').errorCode, 'HAS_DEPENDENCIES');
    assert.equal(deleteTeam(store, 'team-1').errorCode, 'HAS_DEPENDENCIES');
    assert.equal(deleteProject(store, 'proj-1').errorCode, 'HAS_DEPENDENCIES');

    // Explicit bottom-up resolution succeeds cleanly
    assert.equal(deleteTask(store, 'task-1').ok, true);
    assert.equal(deleteProject(store, 'proj-1').ok, true);
    assert.equal(removeMembership(store, 'mem-1').ok, true);
    assert.equal(deleteTeam(store, 'team-1').ok, true);
    assert.equal(deleteDepartment(store, 'dept-1').ok, true);
    assert.equal(deleteOrganization(store, 'org-1').ok, true);
  });

  it('enforces explicit cross-org reassignment safety and isolated team role updates', () => {
    const { store } = createSeededStore();
    createOrganization(store, { id: 'org-1', name: 'Org 1' });
    createOrganization(store, { id: 'org-2', name: 'Org 2' });
    createDepartment(store, { id: 'dept-1', organizationId: 'org-1', name: 'Eng' });
    createTeam(store, { id: 'team-1', organizationId: 'org-1', departmentId: 'dept-1', name: 'T1' });
    createTeam(store, { id: 'team-2', organizationId: 'org-1', departmentId: 'dept-1', name: 'T2' });

    // Reassigning dept-1 to org-2 fails because teams still reference it
    assert.equal(reassignDepartmentOrganization(store, 'dept-1', 'org-2').errorCode, 'HAS_DEPENDENCIES');

    // Independent team roles for the same user
    assignMembership(store, { id: 'm1', userId: 'u-1', roleId: 'r-team-lead', scopeType: 'team', scopeId: 'team-1' });
    assignMembership(store, { id: 'm2', userId: 'u-1', roleId: 'r-team-lead', scopeType: 'team', scopeId: 'team-2' });

    // Mismatched scopeType role rejected
    assert.equal(updateMembershipRole(store, 'm1', 'r-org').errorCode, 'SCOPE_TYPE_ROLE_MISMATCH');

    // Changing role in team-1 leaves team-2 untouched
    assert.equal(updateMembershipRole(store, 'm1', 'r-team-member').ok, true);
    const s = store.getState();
    assert.equal(s.memberships.find((m) => m.id === 'm1').roleId, 'r-team-member');
    assert.equal(s.memberships.find((m) => m.id === 'm2').roleId, 'r-team-lead');
  });
});

describe('Domain Services: Shared Projects & Shared Tasks (2 -> 1 Atomic Transition & Cardinality)', () => {
  it('enforces >=2 junction cardinality and atomically transitions shared project & shared task from 2 teams to 1', () => {
    const { store, storage } = createSeededStore();

    createOrganization(store, { id: 'org-1', name: 'Org 1' });
    createDepartment(store, { id: 'dept-1', organizationId: 'org-1', name: 'Eng' });
    createTeam(store, { id: 'team-1', organizationId: 'org-1', departmentId: 'dept-1', name: 'Core' });
    createTeam(store, { id: 'team-2', organizationId: 'org-1', departmentId: 'dept-1', name: 'AI' });

    // Reject single-team junction creation on project
    const badProj = createProject(store, {
      id: 'p-bad',
      organizationId: 'org-1',
      departmentId: 'dept-1',
      sharedTeamIds: ['team-1'],
      title: 'Invalid 1-team junction',
    });
    assert.equal(badProj.ok, false);
    assert.equal(badProj.errorCode, 'JUNCTION_MIN_TWO_TEAMS');

    // Create shared project with 2 teams
    const projRes = createProject(store, {
      id: 'p-shared',
      organizationId: 'org-1',
      departmentId: 'dept-1',
      sharedTeamIds: ['team-1', 'team-2'],
      title: 'Shared Project',
    });
    assert.equal(projRes.ok, true);
    assert.equal(projRes.project.teamId, null);
    assert.deepEqual(getProjectTeamIds(projRes.state, 'p-shared'), ['team-1', 'team-2']);

    // Reject single-team junction creation on task
    const badTask = createTask(store, {
      id: 't-bad',
      projectId: 'p-shared',
      sharedTeamIds: ['team-1'],
      title: 'Bad 1-team task',
    });
    assert.equal(badTask.ok, false);
    assert.equal(badTask.errorCode, 'JUNCTION_MIN_TWO_TEAMS');

    // Create shared task with 2 teams (single source of truth)
    const taskRes = createTask(store, {
      id: 't-shared',
      projectId: 'p-shared',
      sharedTeamIds: ['team-1', 'team-2'],
      title: 'Shared Task',
    });
    assert.equal(taskRes.ok, true);
    assert.equal(taskRes.task.teamId, null);
    assert.deepEqual(getTaskTeamIds(taskRes.state, 't-shared'), ['team-1', 'team-2']);

    // Cannot remove team-2 from project while task still references team-2
    const blockedProjRemove = removeTeamFromProject(store, 'p-shared', 'team-2');
    assert.equal(blockedProjRemove.ok, false);
    assert.equal(blockedProjRemove.errorCode, 'TEAM_IN_USE_BY_TASKS');

    // Atomic 2 -> 1 transition on shared task
    const taskDown = removeTeamFromTask(store, 't-shared', 'team-2');
    assert.equal(taskDown.ok, true);
    assert.equal(taskDown.task.teamId, 'team-1');
    assert.equal(taskDown.state.taskTeams.filter((tt) => tt.taskId === 't-shared').length, 0);

    // Atomic 2 -> 1 transition on shared project
    const projDown = removeTeamFromProject(store, 'p-shared', 'team-2');
    assert.equal(projDown.ok, true);
    assert.equal(projDown.project.teamId, 'team-1');
    assert.equal(projDown.state.projectTeams.filter((pt) => pt.projectId === 'p-shared').length, 0);

    // Atomic 1 -> 2 transition back up via addTeamToProject & addTeamToTask
    const projUp = addTeamToProject(store, 'p-shared', 'team-2');
    assert.equal(projUp.ok, true);
    assert.equal(projUp.project.teamId, null);
    assert.equal(projUp.state.projectTeams.filter((pt) => pt.projectId === 'p-shared').length, 2);

    const taskUp = addTeamToTask(store, 't-shared', 'team-2');
    assert.equal(taskUp.ok, true);
    assert.equal(taskUp.task.teamId, null);
    assert.equal(taskUp.state.taskTeams.filter((tt) => tt.taskId === 't-shared').length, 2);

    // Atomic rollback on QuotaExceededError during multi-step relationship update
    const rawBeforeQuota = storage.getItem(STORE_KEY);
    const stateBeforeQuota = store.getState();
    storage.setMaxChars(rawBeforeQuota.length + 5); // force failure on next write

    const quotaFail = updateProjectRelationships(store, 'p-shared', {
      organizationId: 'org-1',
      departmentId: 'dept-1',
      sharedTeamIds: ['team-1', 'team-2'],
    });
    assert.equal(quotaFail.ok, false);
    assert.equal(quotaFail.errorCode, 'QUOTA_EXCEEDED');
    assert.deepEqual(store.getState(), stateBeforeQuota);
    assert.equal(storage.getItem(STORE_KEY), rawBeforeQuota);
  });
});

describe('Domain Services: Task Ordering, Movement & Fixed Status Validation', () => {
  it('moves tasks within the same column and between columns with normalized contiguous 0..n-1 orders', () => {
    const { store, storage } = createSeededStore();

    createProject(store, { id: 'p-1', scope: 'personal', title: 'Personal Board' });
    createTask(store, { id: 't-a', projectId: 'p-1', title: 'A', status: 'todo' });
    createTask(store, { id: 't-b', projectId: 'p-1', title: 'B', status: 'todo' });
    createTask(store, { id: 't-c', projectId: 'p-1', title: 'C', status: 'todo' });
    createTask(store, { id: 't-d', projectId: 'p-1', title: 'D', status: 'in_progress' });

    // Same-column move: A (0) -> index 2 => [B, C, A]
    const sameMove = moveTask(store, 't-a', { toStatus: 'todo', toIndex: 2 });
    assert.equal(sameMove.ok, true);
    const todoAfterSame = listProjectTasksByStatus(store.getState(), 'p-1', 'todo');
    assert.deepEqual(todoAfterSame.map((t) => [t.id, t.order]), [
      ['t-b', 0],
      ['t-c', 1],
      ['t-a', 2],
    ]);

    // Cross-column move: C (todo idx 1) -> in_progress idx 0
    const crossMove = moveTask(store, 't-c', { toStatus: 'in_progress', toIndex: 0 });
    assert.equal(crossMove.ok, true);

    const todoAfterCross = listProjectTasksByStatus(store.getState(), 'p-1', 'todo');
    const progAfterCross = listProjectTasksByStatus(store.getState(), 'p-1', 'in_progress');
    assert.deepEqual(todoAfterCross.map((t) => [t.id, t.order]), [
      ['t-b', 0],
      ['t-a', 1],
    ]);
    assert.deepEqual(progAfterCross.map((t) => [t.id, t.order]), [
      ['t-c', 0],
      ['t-d', 1],
    ]);

    // Invalid status rejected atomically without mutating store
    const rawBefore = storage.getItem(STORE_KEY);
    const badMove = moveTask(store, 't-c', { toStatus: 'blocked', toIndex: 0 });
    assert.equal(badMove.ok, false);
    assert.equal(badMove.errorCode, 'INVALID_STATUS');
    assert.equal(storage.getItem(STORE_KEY), rawBefore);
  });
});

describe('Domain Services: Due-Date Review Cleanup & Explicit Migration Review Resolution', () => {
  it('resolves unassigned tasks, unmapped permission groups, and incomplete dates explicitly with full audit trail', () => {
    const v3Raw = JSON.stringify({
      theme: 'light',
      user: { name: 'Aylin', email: 'aylin@odysseus.ir' },
      activeProjectId: 'missing-proj',
      projects: [{ id: 'proj-1', title: 'Workspace Project', org: 'Org' }],
      sheets: [
        {
          id: 'sheet-1',
          title: 'Main',
          lists: [
            {
              id: 'list-1',
              title: 'Backlog',
              sections: {
                todo: [
                  {
                    id: 'legacy-t1',
                    title: 'Fix auth',
                    dueDate: '۱۴ آذر',
                    timeLogged: '01:00:00',
                    files: [],
                    checklist: [],
                    comments: [],
                  },
                ],
                doing: [],
                done: [],
              },
            },
          ],
        },
      ],
      teams: [{ id: 'team-admin', title: 'مدیر', members: ['Aylin'] }],
      chats: [],
      workTimes: [],
      allMembers: ['Aylin'],
    });

    const storage = createMockStorage({ initialEntries: { [LEGACY_KEY_V3]: v3Raw } });
    const mig = runMigration(storage, { now: '2026-12-08T08:00:00.000Z' });
    assert.equal(mig.ok, true);

    const store = createStore({ storage });
    assert.equal(store.load().ok, true);

    // Reject resolving unassigned task without explicit valid project
    assert.equal(
      resolveUnassignedTask(store, 'task-v3-legacy-t1', {
        action: 'assign_to_project',
        targetProjectId: 'non-existent',
      }).errorCode,
      'EXPLICIT_TARGET_PROJECT_REQUIRED',
    );

    // Assign explicitly to migrated project without guessing dueDate
    const resAssign = resolveUnassignedTask(store, 'task-v3-legacy-t1', {
      action: 'assign_to_project',
      targetProjectId: 'proj-v3-proj-1',
    });
    assert.equal(resAssign.ok, true);
    assert.equal(resAssign.state.migrationReview.unassignedTasks.length, 0);
    assert.equal(resAssign.state.tasks.length, 1);
    assert.equal(resAssign.state.tasks[0].dueDate, null);
    assert.equal(resAssign.state.tasks[0].legacyDueDate.needsReview, true);
    assert.equal(resAssign.state.tasks[0].legacyDueDate.raw, '۱۴ آذر');

    // Update dueDate explicitly -> cleans review flag while preserving raw legacy date
    const dueUpdate = updateTask(store, 'task-v3-legacy-t1', { dueDate: '2026-12-05' });
    assert.equal(dueUpdate.ok, true);
    assert.equal(dueUpdate.task.dueDate, '2026-12-05');
    assert.equal(dueUpdate.task.legacyDueDate.needsReview, false);
    assert.equal(dueUpdate.task.legacyDueDate.raw, '۱۴ آذر');
    assert.equal(dueUpdate.state.migrationReview.incompleteDates.length, 0);

    // Reject mapping permission group without explicit scopeType
    assert.equal(
      resolveUnmappedPermissionGroup(store, 'team-admin', {
        action: 'map_to_role',
        permissions: ['org.manage'],
      }).errorCode,
      'EXPLICIT_SCOPE_TYPE_REQUIRED',
    );

    // Map explicitly to scoped Role -> preserves original legacyData.permissionGroups + audit trail
    const mapRole = resolveUnmappedPermissionGroup(store, 'team-admin', {
      action: 'map_to_role',
      scopeType: 'team',
      permissions: ['task.edit', 'task.delete'],
    });
    assert.equal(mapRole.ok, true);
    assert.equal(mapRole.state.migrationReview.unmappedPermissionGroups.length, 0);
    assert.equal(mapRole.state.legacyData.permissionGroups.length, 1);
    assert.equal(mapRole.state.roles.some((r) => r.id === mapRole.createdEntityId), true);
    assert.equal(
      mapRole.state.migrationReview.resolutions.some((r) => r.type === 'PERMISSION_GROUP_RESOLVED'),
      true,
    );
  });
});