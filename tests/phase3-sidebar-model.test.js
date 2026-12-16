import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyState } from '../src/core/store.js';
import { buildSidebarModel } from '../src/ui/sidebar.js';

describe('Phase 3 Sidebar Tree Model (Database Relationships & Zero Duplication)', () => {
  it('reflects Organization -> Department -> Team hierarchy, isolates personal projects, and lists shared projects once', () => {
    const now = '2026-12-08T08:00:00.000Z';
    const state = createEmptyState(now);

    state.organizations.push({ id: 'org-1', name: 'سازمان الف', createdAt: now });
    state.departments.push({ id: 'dept-1', organizationId: 'org-1', name: 'دپارتمان فنی', createdAt: now });
    state.teams.push(
      { id: 'team-1', organizationId: 'org-1', departmentId: 'dept-1', name: 'تیم هسته', createdAt: now },
      { id: 'team-2', organizationId: 'org-1', departmentId: 'dept-1', name: 'تیم داده', createdAt: now },
    );

    state.projects.push(
      {
        id: 'p-personal',
        scope: 'personal',
        organizationId: null,
        departmentId: null,
        teamId: null,
        title: 'پروژه شخصی',
        createdAt: now,
      },
      {
        id: 'p-unlinked',
        scope: 'scoped',
        organizationId: null,
        departmentId: null,
        teamId: null,
        title: 'پروژه مستقل',
        createdAt: now,
      },
      {
        id: 'p-single',
        scope: 'scoped',
        organizationId: 'org-1',
        departmentId: 'dept-1',
        teamId: 'team-1',
        title: 'پروژه تک‌تیمی',
        createdAt: now,
      },
      {
        id: 'p-shared',
        scope: 'scoped',
        organizationId: 'org-1',
        departmentId: 'dept-1',
        teamId: null,
        title: 'پروژه مشترک',
        createdAt: now,
      },
    );

    state.projectTeams.push(
      { id: 'pt-1', projectId: 'p-shared', teamId: 'team-1', createdAt: now },
      { id: 'pt-2', projectId: 'p-shared', teamId: 'team-2', createdAt: now },
    );

    state.migrationReview.unassignedTasks.push({ id: 'u-t1' });
    state.migrationReview.conflicts.push({ id: 'c-1', resolutionStatus: 'pending' });
    state.migrationReview.conflicts.push({ id: 'c-2', resolutionStatus: 'resolved' });

    const model = buildSidebarModel(state);

    assert.equal(model.orgTree.length, 1);
    assert.equal(model.orgTree[0].departments.length, 1);
    assert.equal(model.orgTree[0].departments[0].teams.length, 2);
    assert.equal(model.orgTree[0].departments[0].teams[0].projectCount, 2);
    assert.equal(model.orgTree[0].departments[0].teams[1].projectCount, 1);

    assert.equal(model.sharedProjects.length, 1);
    assert.equal(model.sharedProjects[0].id, 'p-shared');
    assert.equal(model.sharedProjects[0].teamCount, 2);

    assert.deepEqual(model.personalProjects.map((p) => p.id), ['p-personal']);
    assert.deepEqual(model.unlinkedScopedProjects.map((p) => p.id), ['p-unlinked']);
    assert.equal(model.pendingReviewCount, 2);
  });
});