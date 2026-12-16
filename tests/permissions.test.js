import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyState } from '../src/core/store.js';
import { evaluatePermission, hasPermission } from '../src/core/permissions.js';

function createPermissionFixture() {
  const state = createEmptyState('2026-12-08T08:00:00.000Z');
  state.users.push({ id: 'u-1', name: 'Aylin', email: 'aylin@odysseus.ir' });
  state.roles.push(
    { id: 'role-org-owner', scopeType: 'organization', permissions: ['org.manage', 'task.delete'] },
    { id: 'role-team-lead', scopeType: 'team', permissions: ['task.create', 'task.delete'] },
    { id: 'role-team-member', scopeType: 'team', permissions: ['task.create'] },
  );
  state.memberships.push(
    { id: 'm-org', userId: 'u-1', roleId: 'role-org-owner', scopeType: 'organization', scopeId: 'org-1' },
    { id: 'm-t1', userId: 'u-1', roleId: 'role-team-lead', scopeType: 'team', scopeId: 'team-1' },
    { id: 'm-t2', userId: 'u-1', roleId: 'role-team-member', scopeType: 'team', scopeId: 'team-2' },
  );
  return state;
}

describe('Scope-Explicit Permission Evaluation (No Automatic Inheritance)', () => {
  it('isolates roles across different teams for the same user', () => {
    const state = createPermissionFixture();

    assert.equal(
      hasPermission(state, { userId: 'u-1', permission: 'task.delete', scopeType: 'team', scopeId: 'team-1' }),
      true,
    );
    assert.equal(
      hasPermission(state, { userId: 'u-1', permission: 'task.delete', scopeType: 'team', scopeId: 'team-2' }),
      false,
    );
    assert.equal(
      hasPermission(state, { userId: 'u-1', permission: 'task.create', scopeType: 'team', scopeId: 'team-2' }),
      true,
    );
  });

  it('does NOT inherit organization permissions into departments or teams by default', () => {
    const state = createPermissionFixture();

    // u-1 has 'org.manage' and 'task.delete' in org-1, but NOT in team-2 or dept-1
    assert.equal(
      hasPermission(state, { userId: 'u-1', permission: 'org.manage', scopeType: 'organization', scopeId: 'org-1' }),
      true,
    );
    assert.equal(
      hasPermission(state, { userId: 'u-1', permission: 'org.manage', scopeType: 'team', scopeId: 'team-2' }),
      false,
    );
    assert.equal(
      hasPermission(state, { userId: 'u-1', permission: 'task.delete', scopeType: 'department', scopeId: 'dept-1' }),
      false,
    );
  });

  it('fails closed and reports diagnostics when membership.scopeType mismatches role.scopeType', () => {
    const state = createPermissionFixture();
    state.memberships.push({
      id: 'm-tampered',
      userId: 'u-1',
      roleId: 'role-org-owner', // organization scopeType
      scopeType: 'team', // mismatched team scopeType
      scopeId: 'team-3',
    });

    const result = evaluatePermission(state, {
      userId: 'u-1',
      permission: 'org.manage',
      scopeType: 'team',
      scopeId: 'team-3',
    });

    assert.equal(result.allowed, false);
    assert.equal(result.reason, 'INTEGRITY_FAILURE');
    assert.equal(result.diagnostics.some((d) => d.startsWith('SCOPE_TYPE_MISMATCH:')), true);
  });

  it('supports future extensibility via custom inheritanceResolver without changing core logic', () => {
    const state = createPermissionFixture();
    const customResolver = (_s, scope) =>
      scope.scopeType === 'team' ? [{ scopeType: 'organization', scopeId: 'org-1' }] : [];

    assert.equal(
      hasPermission(
        state,
        { userId: 'u-1', permission: 'org.manage', scopeType: 'team', scopeId: 'team-2' },
        { inheritanceResolver: customResolver },
      ),
      true,
    );
  });
});