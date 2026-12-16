import { ApiError } from "@/services/apiError";
import { ROLES } from "@/models/constants";
import {
  DEFAULT_BOARD_COLUMNS,
  createBoardColumnRecord,
  createCommentRecord,
  createDepartmentRecord,
  createTeamRecord,
} from "@/models/organization";
import { getDisplayName } from "@/utils/profile";
import { delay, mutateDb, readDb, requireSessionUserId } from "./mockDb";

function assertMember(db, orgId, userId) {
  const membership = db.memberships.find((m) => m.organizationId === orgId && m.userId === userId);
  if (!membership) throw new ApiError("forbidden", "Not a member of this organization", 403);
  return membership;
}

export async function getHierarchy(orgId) {
  await delay();
  const userId = requireSessionUserId();
  const db = readDb();
  assertMember(db, orgId, userId);

  const organization = db.organizations.find((o) => o.id === orgId);
  if (!organization) throw new ApiError("not_found", "Organization not found", 404);

  const departments = db.departments.filter((d) => d.organizationId === orgId);
  const teams = db.teams.filter((t) => t.organizationId === orgId);
  const members = db.memberships
    .filter((m) => m.organizationId === orgId)
    .map((m) => {
      const user = db.users.find((u) => u.id === m.userId);
      return {
        userId: m.userId,
        role: m.role,
        joinedAt: m.joinedAt,
        name: getDisplayName(user) || user?.email || user?.phone || m.userId,
        email: user?.email ?? "",
        avatarUrl: user?.avatarUrl ?? null,
        jobTitle: user?.jobTitle ?? "",
      };
    });

  return { organization, departments, teams, members };
}

export async function updateOrganization(orgId, patch) {
  await delay();
  const userId = requireSessionUserId();
  return mutateDb((db) => {
    assertMember(db, orgId, userId);
    const org = db.organizations.find((o) => o.id === orgId);
    if (!org) throw new ApiError("not_found", "Organization not found", 404);
    if (typeof patch.name === "string" && patch.name.trim()) org.name = patch.name.trim();
    if (typeof patch.description === "string") org.description = patch.description.trim();
    if ("logoUrl" in patch) org.logoUrl = patch.logoUrl;
    return { ...org };
  });
}

export async function createDepartment({ orgId, name, description }) {
  await delay();
  const userId = requireSessionUserId();
  if (!String(name ?? "").trim()) throw new ApiError("validation_error", "Department name required", 422);

  return mutateDb((db) => {
    assertMember(db, orgId, userId);
    const dept = createDepartmentRecord({ organizationId: orgId, name, description });
    db.departments.push(dept);
    return dept;
  });
}

export async function updateDepartment(deptId, patch) {
  await delay();
  const userId = requireSessionUserId();
  return mutateDb((db) => {
    const dept = db.departments.find((d) => d.id === deptId);
    if (!dept) throw new ApiError("not_found", "Department not found", 404);
    assertMember(db, dept.organizationId, userId);
    if (typeof patch.name === "string" && patch.name.trim()) dept.name = patch.name.trim();
    if (typeof patch.description === "string") dept.description = patch.description.trim();
    return { ...dept };
  });
}

export async function createTeam({ orgId, departmentId, name, description }) {
  await delay();
  const userId = requireSessionUserId();
  if (!String(name ?? "").trim()) throw new ApiError("validation_error", "Team name required", 422);

  return mutateDb((db) => {
    assertMember(db, orgId, userId);
    const dept = db.departments.find((d) => d.id === departmentId && d.organizationId === orgId);
    if (!dept) throw new ApiError("not_found", "Department not found", 404);
    const team = createTeamRecord({ organizationId: orgId, departmentId, name, description });
    db.teams.push(team);
    return team;
  });
}

export async function updateTeam(teamId, patch) {
  await delay();
  const userId = requireSessionUserId();
  return mutateDb((db) => {
    const team = db.teams.find((t) => t.id === teamId);
    if (!team) throw new ApiError("not_found", "Team not found", 404);
    assertMember(db, team.organizationId, userId);
    if (typeof patch.name === "string" && patch.name.trim()) team.name = patch.name.trim();
    if (typeof patch.description === "string") team.description = patch.description.trim();
    return { ...team };
  });
}

export async function updateMemberRole({ orgId, userId: targetUserId, role }) {
  await delay();
  const actorId = requireSessionUserId();
  if (!Object.values(ROLES).includes(role)) {
    throw new ApiError("validation_error", "Invalid role", 422);
  }
  return mutateDb((db) => {
    assertMember(db, orgId, actorId);
    const membership = db.memberships.find((m) => m.organizationId === orgId && m.userId === targetUserId);
    if (!membership) throw new ApiError("not_found", "Member not found", 404);
    membership.role = role;
    return { ...membership };
  });
}

export async function listBoardColumns(teamId, locale = "fa") {
  await delay(60);
  requireSessionUserId();
  return mutateDb((db) => {
    let cols = db.columns.filter((c) => c.teamId === teamId).sort((a, b) => a.order - b.order);
    if (cols.length === 0) {
      cols = DEFAULT_BOARD_COLUMNS.map((def, idx) =>
        createBoardColumnRecord({
          id: `${teamId}_${def.key}`,
          teamId,
          key: def.key,
          title: locale === "en" ? def.titleEn : def.titleFa,
          order: idx,
        })
      );
      db.columns.push(...cols);
    }
    return cols;
  });
}

export async function createBoardColumn({ teamId, title }) {
  await delay();
  requireSessionUserId();
  if (!String(title ?? "").trim()) throw new ApiError("validation_error", "Column title required", 422);
  return mutateDb((db) => {
    const existing = db.columns.filter((c) => c.teamId === teamId);
    const col = createBoardColumnRecord({ teamId, title, order: existing.length });
    db.columns.push(col);
    return col;
  });
}

export async function deleteBoardColumn(columnId) {
  await delay();
  requireSessionUserId();
  return mutateDb((db) => {
    const idx = db.columns.findIndex((c) => c.id === columnId);
    if (idx === -1) return null;
    const removed = db.columns[idx];
    db.columns.splice(idx, 1);

    const remaining = db.columns.filter((c) => c.teamId === removed.teamId).sort((a, b) => a.order - b.order);
    const fallbackId = remaining[0]?.id ?? "todo";
    db.tasks.forEach((task) => {
      if (task.teamId === removed.teamId && task.columnId === columnId) {
        task.columnId = fallbackId;
      }
    });
    return null;
  });
}

export async function listTaskComments(taskId) {
  await delay(50);
  requireSessionUserId();
  const db = readDb();
  return db.comments
    .filter((c) => c.taskId === taskId)
    .map((c) => {
      const author = db.users.find((u) => u.id === c.authorId);
      return {
        ...c,
        authorName: getDisplayName(author) || author?.email || author?.phone || c.authorId,
        authorAvatar: author?.avatarUrl ?? null,
      };
    });
}

export async function addTaskComment({ taskId, body }) {
  await delay();
  const userId = requireSessionUserId();
  if (!String(body ?? "").trim()) throw new ApiError("validation_error", "Comment body required", 422);
  return mutateDb((db) => {
    const comment = createCommentRecord({ taskId, authorId: userId, body });
    db.comments.push(comment);
    const author = db.users.find((u) => u.id === userId);
    return {
      ...comment,
      authorName: getDisplayName(author) || author?.email || author?.phone || userId,
      authorAvatar: author?.avatarUrl ?? null,
    };
  });
}

export async function deleteDepartment(deptId) {
  await delay();
  const userId = requireSessionUserId();
  return mutateDb((db) => {
    const idx = db.departments.findIndex((d) => d.id === deptId);
    if (idx === -1) throw new ApiError("not_found", "Department not found", 404);
    const dept = db.departments[idx];
    assertMember(db, dept.organizationId, userId);

    const removedTeamIds = new Set(db.teams.filter((t) => t.departmentId === deptId).map((t) => t.id));
    db.departments.splice(idx, 1);
    db.teams = db.teams.filter((t) => t.departmentId !== deptId);
    db.columns = db.columns.filter((c) => !removedTeamIds.has(c.teamId));
    db.tasks.forEach((task) => {
      if (task.departmentId === deptId) {
        task.departmentId = null;
        task.teamId = null;
      }
    });
    return null;
  });
}

export async function deleteTeam(teamId) {
  await delay();
  const userId = requireSessionUserId();
  return mutateDb((db) => {
    const idx = db.teams.findIndex((t) => t.id === teamId);
    if (idx === -1) throw new ApiError("not_found", "Team not found", 404);
    const team = db.teams[idx];
    assertMember(db, team.organizationId, userId);

    db.teams.splice(idx, 1);
    db.columns = db.columns.filter((c) => c.teamId !== teamId);
    db.tasks.forEach((task) => {
      if (task.teamId === teamId) {
        task.teamId = null;
      }
    });
    return null;
  });
}
