import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyState } from '../src/core/store.js';
import { validateState } from '../src/core/validators.js';

function createBaseFixture() {
  const now = '2026-12-08T08:00:00.000Z';
  const state = createEmptyState(now);
  state.users.push({ id: 'u-1', name: 'Aylin', email: 'aylin@odysseus.ir' });
  state.roles.push(
    { id: 'r-org', scopeType: 'organization', permissions: ['org.manage'] },
    { id: 'r-team', scopeType: 'team', permissions: ['task.edit'] },
  );
  state.organizations.push(
    { id: 'org-1', name: 'Org 1', ownerId: 'u-1', createdAt: now },
    { id: 'org-2', name: 'Org 2', ownerId: 'u-1', createdAt: now },
  );
  state.departments.push(
    { id: 'dept-1', organizationId: 'org-1', name: 'Eng', createdAt: now },
    { id: 'dept-2', organizationId: 'org-2', name: 'Ops', createdAt: now },
  );
  state.teams.push(
    { id: 'team-1', organizationId: 'org-1', departmentId: 'dept-1', name: 'Core', createdAt: now },
    { id: 'team-2', organizationId: 'org-1', departmentId: 'dept-1', name: 'AI', createdAt: now },
    { id: 'team-other', organizationId: 'org-2', departmentId: 'dept-2', name: 'Other', createdAt: now },
  );
  return state;
}

describe('Project & Task Optional Relationships & Cardinality Validators', () => {
  it('accepts personal, org-level, single-team, and >=2 multi-team projects and tasks', () => {
    const now = '2026-12-08T08:00:00.000Z';
    const state = createBaseFixture();

    state.projects.push(
      {
        id: 'p-personal',
        scope: 'personal',
        ownerId: 'u-1',
        organizationId: null,
        departmentId: null,
        teamId: null,
        title: 'Personal',
        createdAt: now,
      },
      {
        id: 'p-single',
        scope: 'scoped',
        ownerId: 'u-1',
        organizationId: 'org-1',
        departmentId: 'dept-1',
        teamId: 'team-1',
        title: 'Single Team Project',
        createdAt: now,
      },
      {
        id: 'p-shared',
        scope: 'scoped',
        ownerId: 'u-1',
        organizationId: 'org-1',
        departmentId: 'dept-1',
        teamId: null,
        title: 'Shared Project',
        createdAt: now,
      },
    );

    state.projectTeams.push(
      { id: 'pt-1', projectId: 'p-shared', teamId: 'team-1', createdAt: now },
      { id: 'pt-2', projectId: 'p-shared', teamId: 'team-2', createdAt: now },
    );

    state.tasks.push(
      {
        id: 't-personal',
        projectId: 'p-personal',
        teamId: null,
        title: 'Study',
        status: 'todo',
        dueDate: '2026-12-15',
        createdAt: now,
      },
      {
        id: 't-shared',
        projectId: 'p-shared',
        teamId: null,
        title: 'Cross-team task',
        status: 'in_progress',
        dueDate: null,
        createdAt: now,
      },
    );

    state.taskTeams.push(
      { id: 'tt-1', taskId: 't-shared', teamId: 'team-1', assignedAt: now },
      { id: 'tt-2', taskId: 't-shared', teamId: 'team-2', assignedAt: now },
    );

    const res = validateState(state);
    assert.equal(res.valid, true, JSON.stringify(res.errors));
  });

  it('rejects projectTeams and taskTeams with only 1 team row', () => {
    const now = '2026-12-08T08:00:00.000Z';
    const state = createBaseFixture();

    state.projects.push({
      id: 'p-1',
      scope: 'scoped',
      ownerId: 'u-1',
      organizationId: 'org-1',
      departmentId: 'dept-1',
      teamId: null,
      title: 'Bad Shared Project',
      createdAt: now,
    });
    state.projectTeams.push({ id: 'pt-1', projectId: 'p-1', teamId: 'team-1', createdAt: now });

    state.tasks.push({
      id: 't-1',
      projectId: 'p-1',
      teamId: null,
      title: 'Bad Shared Task',
      status: 'todo',
      dueDate: null,
      createdAt: now,
    });
    state.taskTeams.push({ id: 'tt-1', taskId: 't-1', teamId: 'team-1', assignedAt: now });

    const res = validateState(state);
    assert.equal(res.valid, false);
    const codes = new Set(res.errors.map((e) => e.code));
    assert.equal(codes.has('P_4_JUNCTION_MIN_TWO_TEAMS'), true);
    assert.equal(codes.has('T_3_JUNCTION_MIN_TWO_TEAMS'), true);
  });

  it('rejects cross-organization project/task links, custom statuses, and impossible dates', () => {
    const now = '2026-12-08T08:00:00.000Z';
    const state = createBaseFixture();

    state.projects.push({
      id: 'p-bad',
      scope: 'scoped',
      ownerId: 'u-1',
      organizationId: 'org-1',
      departmentId: 'dept-2', // belongs to org-2!
      teamId: null,
      columns: [], // disallowed in Phase 1
      title: 'Mismatch',
      createdAt: now,
    });

    state.tasks.push({
      id: 't-bad',
      projectId: 'p-bad',
      teamId: 'team-other',
      title: 'Bad Task',
      status: 'review', // custom status disallowed in Phase 1
      dueDate: '2026-02-31',
      createdAt: '2026-12-08T11:30:00+03:30', // non-canonical UTC
    });

    const res = validateState(state);
    assert.equal(res.valid, false);
    const codes = new Set(res.errors.map((e) => e.code));
    assert.equal(codes.has('P_0_CUSTOM_COLUMNS_DISALLOWED_IN_PHASE_1'), true);
    assert.equal(codes.has('P_3_DEPT_ORG_MISMATCH'), true);
    assert.equal(codes.has('T_4_TEAM_OUTSIDE_PROJECT_ORG'), true);
    assert.equal(codes.has('T_5_INVALID_STATUS'), true);
    assert.equal(codes.has('T_5_INVALID_DUE_DATE'), true);
    assert.equal(codes.has('T_5_INVALID_CREATED_AT'), true);
  });

  it('rejects membership when membership.scopeType mismatches role.scopeType', () => {
    const now = '2026-12-08T08:00:00.000Z';
    const state = createBaseFixture();
    state.memberships.push({
      id: 'mem-bad',
      userId: 'u-1',
      roleId: 'r-org', // organization role
      scopeType: 'team', // assigned to team scope!
      scopeId: 'team-1',
      joinedAt: now,
    });

    const res = validateState(state);
    assert.equal(res.valid, false);
    assert.equal(
      res.errors.some((e) => e.code === 'M_5_SCOPE_TYPE_ROLE_MISMATCH'),
      true,
    );
  });
});