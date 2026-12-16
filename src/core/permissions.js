import { SCOPE_TYPES } from './validators.js';

/**
 * Default Phase 1 strategy: strictly NO automatic inheritance across
 * Organization, Department, and Team scopes.
 */
export function noInheritanceStrategy(_state, _scope) {
  return [];
}

/**
 * Evaluates whether a user holds a permission strictly within an explicit scope.
 * - Verifies membership.scopeType === role.scopeType at evaluation time.
 * - Fails closed if role is missing or scopeType mismatches.
 * - Zero coupling with chat, AI, theme, notifications, auth, or app settings.
 */
export function evaluatePermission(
  state,
  { userId, permission, scopeType, scopeId },
  { inheritanceResolver = noInheritanceStrategy } = {},
) {
  const diagnostics = [];

  if (
    !state ||
    typeof userId !== 'string' ||
    !userId.trim() ||
    typeof permission !== 'string' ||
    !permission.trim() ||
    !SCOPE_TYPES.includes(scopeType) ||
    typeof scopeId !== 'string' ||
    !scopeId.trim()
  ) {
    diagnostics.push('INVALID_PERMISSION_REQUEST');
    return {
      allowed: false,
      reason: 'INVALID_REQUEST',
      matchedMembershipId: null,
      diagnostics,
    };
  }

  const memberships = Array.isArray(state.memberships) ? state.memberships : [];
  const roles = Array.isArray(state.roles) ? state.roles : [];
  const roleById = new Map(roles.map((r) => [r.id, r]));

  const inheritedScopes =
    typeof inheritanceResolver === 'function'
      ? inheritanceResolver(state, { scopeType, scopeId }) || []
      : [];

  const scopesToCheck = [{ scopeType, scopeId }, ...inheritedScopes];

  for (const targetScope of scopesToCheck) {
    if (!SCOPE_TYPES.includes(targetScope.scopeType)) {
      diagnostics.push(`INVALID_RESOLVED_SCOPE:${String(targetScope.scopeType)}`);
      continue;
    }

    const matchingMemberships = memberships.filter(
      (m) =>
        m.userId === userId &&
        m.scopeType === targetScope.scopeType &&
        m.scopeId === targetScope.scopeId,
    );

    for (const mem of matchingMemberships) {
      const role = roleById.get(mem.roleId);
      if (!role) {
        diagnostics.push(`MISSING_ROLE:${mem.id}:${mem.roleId}`);
        continue;
      }

      if (mem.scopeType !== role.scopeType) {
        diagnostics.push(`SCOPE_TYPE_MISMATCH:${mem.id}:${mem.scopeType}!=${role.scopeType}`);
        continue;
      }

      if (!Array.isArray(role.permissions)) {
        diagnostics.push(`INVALID_ROLE_PERMISSIONS:${role.id}`);
        continue;
      }

      if (role.permissions.includes(permission) || role.permissions.includes('*')) {
        return {
          allowed: true,
          reason: 'GRANTED',
          matchedMembershipId: mem.id,
          diagnostics,
        };
      }
    }
  }

  return {
    allowed: false,
    reason: diagnostics.length > 0 ? 'INTEGRITY_FAILURE' : 'DENIED',
    matchedMembershipId: null,
    diagnostics,
  };
}

export function hasPermission(state, request, options) {
  return evaluatePermission(state, request, options).allowed;
}