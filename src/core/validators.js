import { isValidIsoDate, isCanonicalUtcTimestamp } from '../utils/date-calendar.js';

export const SCHEMA_VERSION = 1;
export const STANDARD_TASK_STATUSES = Object.freeze(['todo', 'in_progress', 'done']);
export const SCOPE_TYPES = Object.freeze(['organization', 'department', 'team']);
export const PROJECT_SCOPES = Object.freeze(['personal', 'scoped']);

function addError(errors, code, path, message) {
  errors.push({ code, path, message });
}

function indexById(list, label, errors) {
  const map = new Map();
  if (!Array.isArray(list)) {
    addError(errors, 'INVALID_COLLECTION', label, `${label} must be an array`);
    return map;
  }
  list.forEach((item, idx) => {
    if (!item || typeof item.id !== 'string' || !item.id.trim()) {
      addError(errors, 'MISSING_ID', `${label}[${idx}]`, 'Entity must have a non-empty string id');
      return;
    }
    if (map.has(item.id)) {
      addError(errors, 'DUPLICATE_ID', `${label}[${idx}]`, `Duplicate id "${item.id}" in ${label}`);
      return;
    }
    map.set(item.id, item);
  });
  return map;
}

function buildContext(state, errors) {
  return {
    users: indexById(state.users, 'users', errors),
    roles: indexById(state.roles, 'roles', errors),
    memberships: indexById(state.memberships, 'memberships', errors),
    organizations: indexById(state.organizations, 'organizations', errors),
    departments: indexById(state.departments, 'departments', errors),
    teams: indexById(state.teams, 'teams', errors),
    projects: indexById(state.projects, 'projects', errors),
    projectTeams: Array.isArray(state.projectTeams) ? state.projectTeams : null,
    tasks: indexById(state.tasks, 'tasks', errors),
    taskTeams: Array.isArray(state.taskTeams) ? state.taskTeams : null,
  };
}

function validateHierarchy(ctx, errors) {
  // Departments -> Organization (required)
  for (const [deptId, dept] of ctx.departments.entries()) {
    if (typeof dept.organizationId !== 'string' || !ctx.organizations.has(dept.organizationId)) {
      addError(
        errors,
        'H_1_INVALID_DEPARTMENT_ORG',
        `departments.${deptId}`,
        `Department "${deptId}" must reference an existing organizationId`,
      );
    }
  }

  // Teams -> Department & Organization (required and consistent)
  for (const [teamId, team] of ctx.teams.entries()) {
    const dept = ctx.departments.get(team.departmentId);
    if (!dept) {
      addError(
        errors,
        'H_2_INVALID_TEAM_DEPT',
        `teams.${teamId}`,
        `Team "${teamId}" must reference an existing departmentId`,
      );
      continue;
    }
    if (typeof team.organizationId !== 'string' || !ctx.organizations.has(team.organizationId)) {
      addError(
        errors,
        'H_3_INVALID_TEAM_ORG',
        `teams.${teamId}`,
        `Team "${teamId}" must reference an existing organizationId`,
      );
    } else if (team.organizationId !== dept.organizationId) {
      addError(
        errors,
        'H_4_TEAM_ORG_DEPT_MISMATCH',
        `teams.${teamId}`,
        `Team "${teamId}" organizationId does not match its department's organizationId`,
      );
    }
  }
}

function validateRolesAndMemberships(ctx, errors) {
  for (const [roleId, role] of ctx.roles.entries()) {
    if (!SCOPE_TYPES.includes(role.scopeType)) {
      addError(
        errors,
        'R_1_INVALID_ROLE_SCOPE',
        `roles.${roleId}`,
        `Role "${roleId}" has invalid scopeType "${role.scopeType}"`,
      );
    }
    if (!Array.isArray(role.permissions)) {
      addError(
        errors,
        'R_2_INVALID_ROLE_PERMISSIONS',
        `roles.${roleId}`,
        `Role "${roleId}" permissions must be an array`,
      );
    }
  }

  const uniqueMembershipKeys = new Set();

  for (const [memId, mem] of ctx.memberships.entries()) {
    if (!ctx.users.has(mem.userId)) {
      addError(
        errors,
        'M_1_INVALID_USER',
        `memberships.${memId}`,
        `Membership "${memId}" references non-existent userId "${mem.userId}"`,
      );
    }

    const role = ctx.roles.get(mem.roleId);
    if (!role) {
      addError(
        errors,
        'M_2_INVALID_ROLE',
        `memberships.${memId}`,
        `Membership "${memId}" references non-existent roleId "${mem.roleId}"`,
      );
    }

    if (!SCOPE_TYPES.includes(mem.scopeType)) {
      addError(
        errors,
        'M_3_INVALID_SCOPE_TYPE',
        `memberships.${memId}`,
        `Membership "${memId}" has invalid scopeType "${mem.scopeType}"`,
      );
    } else {
      const scopeExists =
        (mem.scopeType === 'organization' && ctx.organizations.has(mem.scopeId)) ||
        (mem.scopeType === 'department' && ctx.departments.has(mem.scopeId)) ||
        (mem.scopeType === 'team' && ctx.teams.has(mem.scopeId));

      if (!scopeExists) {
        addError(
          errors,
          'M_4_INVALID_SCOPE_TARGET',
          `memberships.${memId}`,
          `Membership "${memId}" references non-existent ${mem.scopeType} "${mem.scopeId}"`,
        );
      }

      if (role && role.scopeType !== mem.scopeType) {
        addError(
          errors,
          'M_5_SCOPE_TYPE_ROLE_MISMATCH',
          `memberships.${memId}`,
          `Membership "${memId}" scopeType "${mem.scopeType}" does not match role "${role.id}" scopeType "${role.scopeType}"`,
        );
      }
    }

    const compositeKey = `${mem.userId}::${mem.scopeType}::${mem.scopeId}`;
    if (uniqueMembershipKeys.has(compositeKey)) {
      addError(
        errors,
        'M_6_DUPLICATE_MEMBERSHIP',
        `memberships.${memId}`,
        `Duplicate membership for user "${mem.userId}" in ${mem.scopeType} "${mem.scopeId}"`,
      );
    } else {
      uniqueMembershipKeys.add(compositeKey);
    }
  }
}

function validateProjectsAndJunction(ctx, errors) {
  const projectTeamsByProject = new Map();

  if (ctx.projectTeams === null) {
    addError(errors, 'INVALID_COLLECTION', 'projectTeams', 'projectTeams must be an array');
  } else {
    const seenPairs = new Set();
    ctx.projectTeams.forEach((row, idx) => {
      if (!row || typeof row.projectId !== 'string' || typeof row.teamId !== 'string') {
        addError(errors, 'P_1_INVALID_PROJECT_TEAM_ROW', `projectTeams[${idx}]`, 'Invalid projectTeams row');
        return;
      }
      if (!ctx.projects.has(row.projectId)) {
        addError(
          errors,
          'P_1_ORPHAN_PROJECT_TEAM_PROJECT',
          `projectTeams[${idx}]`,
          `projectTeams row references missing projectId "${row.projectId}"`,
        );
      }
      if (!ctx.teams.has(row.teamId)) {
        addError(
          errors,
          'P_1_ORPHAN_PROJECT_TEAM_TEAM',
          `projectTeams[${idx}]`,
          `projectTeams row references missing teamId "${row.teamId}"`,
        );
      }

      const pairKey = `${row.projectId}::${row.teamId}`;
      if (seenPairs.has(pairKey)) {
        addError(
          errors,
          'P_4_DUPLICATE_PROJECT_TEAM',
          `projectTeams[${idx}]`,
          `Duplicate projectTeams pair (${row.projectId}, ${row.teamId})`,
        );
      } else {
        seenPairs.add(pairKey);
      }

      if (!projectTeamsByProject.has(row.projectId)) {
        projectTeamsByProject.set(row.projectId, []);
      }
      projectTeamsByProject.get(row.projectId).push(row.teamId);
    });
  }

  for (const [projId, proj] of ctx.projects.entries()) {
    const path = `projects.${projId}`;
    const sharedTeamIds = projectTeamsByProject.get(projId) || [];

    if (!PROJECT_SCOPES.includes(proj.scope)) {
      addError(errors, 'P_0_INVALID_SCOPE', path, `Invalid project scope "${proj.scope}"`);
    }

    if (Object.prototype.hasOwnProperty.call(proj, 'columns')) {
      addError(
        errors,
        'P_0_CUSTOM_COLUMNS_DISALLOWED_IN_PHASE_1',
        path,
        'Custom status columns are disallowed in Phase 1; use standard statuses only',
      );
    }

    // P-1: Nullable FKs referential integrity
    const org = proj.organizationId === null ? null : ctx.organizations.get(proj.organizationId);
    if (proj.organizationId !== null && !org) {
      addError(errors, 'P_1_INVALID_ORG', path, `Project references missing organizationId "${proj.organizationId}"`);
    }

    const dept = proj.departmentId === null ? null : ctx.departments.get(proj.departmentId);
    if (proj.departmentId !== null && !dept) {
      addError(errors, 'P_1_INVALID_DEPT', path, `Project references missing departmentId "${proj.departmentId}"`);
    }

    const team = proj.teamId === null ? null : ctx.teams.get(proj.teamId);
    if (proj.teamId !== null && !team) {
      addError(errors, 'P_1_INVALID_TEAM', path, `Project references missing teamId "${proj.teamId}"`);
    }

    // P-2: Personal isolation
    if (proj.scope === 'personal') {
      if (
        proj.organizationId !== null ||
        proj.departmentId !== null ||
        proj.teamId !== null ||
        sharedTeamIds.length > 0
      ) {
        addError(
          errors,
          'P_2_PERSONAL_PROJECT_HAS_ORG_LINKS',
          path,
          'Personal project must have null organizationId, departmentId, teamId and zero projectTeams rows',
        );
      }
    }

    // P-3: Hierarchy alignment
    if (dept && org && dept.organizationId !== org.id) {
      addError(
        errors,
        'P_3_DEPT_ORG_MISMATCH',
        path,
        `Project departmentId "${dept.id}" does not belong to organizationId "${org.id}"`,
      );
    }
    if (team && dept && team.departmentId !== dept.id) {
      addError(
        errors,
        'P_3_TEAM_DEPT_MISMATCH',
        path,
        `Project teamId "${team.id}" does not belong to departmentId "${dept.id}"`,
      );
    }
    if (team && org && team.organizationId !== org.id) {
      addError(
        errors,
        'P_3_TEAM_ORG_MISMATCH',
        path,
        `Project teamId "${team.id}" does not belong to organizationId "${org.id}"`,
      );
    }

    // P-4: Single vs Multi-team cardinality (>= 2 distinct teams required for junction table)
    if (sharedTeamIds.length > 0) {
      if (proj.teamId !== null) {
        addError(
          errors,
          'P_4_BOTH_TEAM_ID_AND_JUNCTION',
          path,
          'Project with projectTeams entries must have teamId = null',
        );
      }
      const distinctCount = new Set(sharedTeamIds).size;
      if (distinctCount < 2) {
        addError(
          errors,
          'P_4_JUNCTION_MIN_TWO_TEAMS',
          path,
          'projectTeams requires at least 2 distinct teams; use project.teamId for a single-team project',
        );
      }
    }

    // P-5: Shared team scope compatibility
    for (const sharedTeamId of sharedTeamIds) {
      const sharedTeam = ctx.teams.get(sharedTeamId);
      if (!sharedTeam) continue;
      if (org && sharedTeam.organizationId !== org.id) {
        addError(
          errors,
          'P_5_SHARED_TEAM_ORG_MISMATCH',
          path,
          `Shared team "${sharedTeamId}" does not belong to project organization "${org.id}"`,
        );
      }
      if (dept && sharedTeam.departmentId !== dept.id) {
        addError(
          errors,
          'P_5_SHARED_TEAM_DEPT_MISMATCH',
          path,
          `Shared team "${sharedTeamId}" does not belong to project department "${dept.id}"`,
        );
      }
    }
  }

  return projectTeamsByProject;
}

function validateTasksAndJunction(ctx, projectTeamsByProject, errors) {
  const taskTeamsByTask = new Map();

  if (ctx.taskTeams === null) {
    addError(errors, 'INVALID_COLLECTION', 'taskTeams', 'taskTeams must be an array');
  } else {
    const seenPairs = new Set();
    ctx.taskTeams.forEach((row, idx) => {
      if (!row || typeof row.taskId !== 'string' || typeof row.teamId !== 'string') {
        addError(errors, 'T_1_INVALID_TASK_TEAM_ROW', `taskTeams[${idx}]`, 'Invalid taskTeams row');
        return;
      }
      if (!ctx.tasks.has(row.taskId)) {
        addError(
          errors,
          'T_1_ORPHAN_TASK_TEAM_TASK',
          `taskTeams[${idx}]`,
          `taskTeams row references missing taskId "${row.taskId}"`,
        );
      }
      if (!ctx.teams.has(row.teamId)) {
        addError(
          errors,
          'T_1_ORPHAN_TASK_TEAM_TEAM',
          `taskTeams[${idx}]`,
          `taskTeams row references missing teamId "${row.teamId}"`,
        );
      }

      const pairKey = `${row.taskId}::${row.teamId}`;
      if (seenPairs.has(pairKey)) {
        addError(
          errors,
          'T_3_DUPLICATE_TASK_TEAM',
          `taskTeams[${idx}]`,
          `Duplicate taskTeams pair (${row.taskId}, ${row.teamId})`,
        );
      } else {
        seenPairs.add(pairKey);
      }

      if (!taskTeamsByTask.has(row.taskId)) {
        taskTeamsByTask.set(row.taskId, []);
      }
      taskTeamsByTask.get(row.taskId).push(row.teamId);
    });
  }

  for (const [taskId, task] of ctx.tasks.entries()) {
    const path = `tasks.${taskId}`;
    const sharedTeamIds = taskTeamsByTask.get(taskId) || [];

    // T-1: Parent project & nullable teamId
    const proj = ctx.projects.get(task.projectId);
    if (!proj) {
      addError(errors, 'T_1_INVALID_PROJECT', path, `Task references missing projectId "${task.projectId}"`);
    }

    if (task.teamId !== null && !ctx.teams.has(task.teamId)) {
      addError(errors, 'T_1_INVALID_TEAM', path, `Task references missing teamId "${task.teamId}"`);
    }

    // T-2: Personal project task isolation
    if (proj && proj.scope === 'personal') {
      if (task.teamId !== null || sharedTeamIds.length > 0) {
        addError(
          errors,
          'T_2_PERSONAL_TASK_HAS_TEAM',
          path,
          'Task inside a personal project must have teamId = null and zero taskTeams rows',
        );
      }
    }

    // T-3: Single vs Multi-team cardinality (>= 2 distinct teams required for junction table)
    if (sharedTeamIds.length > 0) {
      if (task.teamId !== null) {
        addError(
          errors,
          'T_3_BOTH_TEAM_ID_AND_JUNCTION',
          path,
          'Task with taskTeams entries must have teamId = null',
        );
      }
      const distinctCount = new Set(sharedTeamIds).size;
      if (distinctCount < 2) {
        addError(
          errors,
          'T_3_JUNCTION_MIN_TWO_TEAMS',
          path,
          'taskTeams requires at least 2 distinct teams; use task.teamId for a single-team task',
        );
      }
    }

    // T-4: Project scope compatibility
    if (proj && proj.scope !== 'personal') {
      const assignedTeamIds = task.teamId !== null ? [task.teamId] : sharedTeamIds;
      const projectSharedSet = new Set(projectTeamsByProject.get(proj.id) || []);

      for (const tid of assignedTeamIds) {
        const team = ctx.teams.get(tid);
        if (!team) continue;

        if (proj.teamId !== null && tid !== proj.teamId) {
          addError(
            errors,
            'T_4_TEAM_OUTSIDE_SINGLE_TEAM_PROJECT',
            path,
            `Task team "${tid}" does not match single-team project teamId "${proj.teamId}"`,
          );
        } else if (projectSharedSet.size > 0 && !projectSharedSet.has(tid)) {
          addError(
            errors,
            'T_4_TEAM_OUTSIDE_SHARED_PROJECT',
            path,
            `Task team "${tid}" is not part of shared project "${proj.id}"`,
          );
        } else {
          if (proj.departmentId !== null && team.departmentId !== proj.departmentId) {
            addError(
              errors,
              'T_4_TEAM_OUTSIDE_PROJECT_DEPT',
              path,
              `Task team "${tid}" does not belong to project department "${proj.departmentId}"`,
            );
          }
          if (proj.organizationId !== null && team.organizationId !== proj.organizationId) {
            addError(
              errors,
              'T_4_TEAM_OUTSIDE_PROJECT_ORG',
              path,
              `Task team "${tid}" does not belong to project organization "${proj.organizationId}"`,
            );
          }
        }
      }
    }

    // T-5: Fixed Phase 1 status & ISO date / canonical UTC validation
    if (!STANDARD_TASK_STATUSES.includes(task.status)) {
      addError(
        errors,
        'T_5_INVALID_STATUS',
        path,
        `Task status "${task.status}" must be one of: ${STANDARD_TASK_STATUSES.join(', ')}`,
      );
    }

    if (task.dueDate !== null && !isValidIsoDate(task.dueDate)) {
      addError(
        errors,
        'T_5_INVALID_DUE_DATE',
        path,
        `Task dueDate "${task.dueDate}" must be null or a valid ISO 8601 date (YYYY-MM-DD)`,
      );
    }

    if (typeof task.createdAt !== 'string' || !isCanonicalUtcTimestamp(task.createdAt)) {
      addError(
        errors,
        'T_5_INVALID_CREATED_AT',
        path,
        `Task createdAt "${task.createdAt}" must be a canonical UTC timestamp (YYYY-MM-DDTHH:mm:ss.sssZ)`,
      );
    }

    if (
      task.updatedAt !== undefined &&
      task.updatedAt !== null &&
      !isCanonicalUtcTimestamp(task.updatedAt)
    ) {
      addError(
        errors,
        'T_5_INVALID_UPDATED_AT',
        path,
        `Task updatedAt "${task.updatedAt}" must be a canonical UTC timestamp`,
      );
    }
  }
}

export function validateState(state) {
  const errors = [];

  if (!state || typeof state !== 'object') {
    addError(errors, 'INVALID_STATE', 'root', 'State must be an object');
    return { valid: false, errors };
  }

  if (state.schemaVersion !== SCHEMA_VERSION) {
    addError(
      errors,
      'INVALID_SCHEMA_VERSION',
      'schemaVersion',
      `Expected schemaVersion ${SCHEMA_VERSION}, received ${String(state.schemaVersion)}`,
    );
  }

  const ctx = buildContext(state, errors);
  validateHierarchy(ctx, errors);
  validateRolesAndMemberships(ctx, errors);
  const projectTeamsByProject = validateProjectsAndJunction(ctx, errors);
  validateTasksAndJunction(ctx, projectTeamsByProject, errors);

  return { valid: errors.length === 0, errors };
}