import { ApiError } from "@/services/apiError";
import { createId } from "@/utils/id";
import { normalizeDigits } from "@/utils/validation";
import { PERSONAL_WORKSPACE_ID, ROLES, WORKSPACE_TYPES } from "@/models/constants";
import { createMembership, createOrganizationRecord, toWorkspace } from "@/models/workspace";
import { MOCK_AUTO_APPROVE_JOIN } from "./config";
import { delay, mutateDb, readDb, requireSessionUserId } from "./mockDb";

const DEMO_INVITE_CODE = "ODY-DEMO";

export async function listWorkspaces() {
  await delay();
  const userId = requireSessionUserId();
  const db = readDb();
  const owned = [];
  const member = [];

  db.memberships
    .filter((membership) => membership.userId === userId)
    .forEach((membership) => {
      const organization = db.organizations.find((item) => item.id === membership.organizationId);
      if (!organization) return;
      const workspace = toWorkspace(organization, membership.role);
      (membership.role === ROLES.ORG_OWNER ? owned : member).push(workspace);
    });

  return {
    personal: {
      id: PERSONAL_WORKSPACE_ID,
      type: WORKSPACE_TYPES.PERSONAL,
      name: null,
      description: "",
      logoUrl: null,
      role: ROLES.PERSONAL_OWNER,
    },
    owned,
    member,
  };
}

export async function createOrganization({ name, description }) {
  await delay();
  const userId = requireSessionUserId();
  if (!String(name ?? "").trim()) throw new ApiError("validation_error", "Name is required", 422);

  return mutateDb((db) => {
    const organization = createOrganizationRecord({
      id: createId("org"),
      name,
      description,
      ownerId: userId,
    });
    db.organizations.push(organization);
    db.memberships.push(createMembership({ organizationId: organization.id, userId, role: ROLES.ORG_OWNER }));
    return toWorkspace(organization, ROLES.ORG_OWNER);
  });
}

// Joins an existing organization by invite code. In demo mode, entering ODY-DEMO creates
// a sample organization on-demand so the join flow can be tested with a single account.
export async function joinOrganization({ code }) {
  await delay();
  const userId = requireSessionUserId();
  const normalizedCode = normalizeDigits(code).trim().toUpperCase();

  return mutateDb((db) => {
    let organization = db.organizations.find((item) => item.inviteCode === normalizedCode);

    if (!organization && normalizedCode === DEMO_INVITE_CODE) {
      organization = createOrganizationRecord({
        id: "org_demo_sample",
        name: "Odysseus Demo Org",
        description: "Sample workspace joined via ODY-DEMO",
        ownerId: "usr_demo_owner",
        inviteCode: DEMO_INVITE_CODE,
      });
      db.organizations.push(organization);
    }

    if (!organization) throw new ApiError("invalid_invite_code", "Invite code not found", 404);

    const existing = db.memberships.find(
      (item) => item.organizationId === organization.id && item.userId === userId
    );
    if (existing) return { status: "joined", workspace: toWorkspace(organization, existing.role) };

    if (!MOCK_AUTO_APPROVE_JOIN) {
      organization.joinRequests = [
        ...(organization.joinRequests ?? []),
        { userId, requestedAt: new Date().toISOString() },
      ];
      return { status: "pending", workspace: null };
    }

    db.memberships.push(createMembership({ organizationId: organization.id, userId, role: ROLES.EMPLOYEE }));
    return { status: "joined", workspace: toWorkspace(organization, ROLES.EMPLOYEE) };
  });
}

// Deletes an organization and cascades removal of its memberships, departments, teams, columns, and tasks.
export async function deleteOrganization(orgId) {
  await delay();
  const userId = requireSessionUserId();

  return mutateDb((db) => {
    const orgIdx = db.organizations.findIndex((item) => item.id === orgId);
    if (orgIdx === -1) throw new ApiError("not_found", "Organization not found", 404);

    const membership = db.memberships.find((m) => m.organizationId === orgId && m.userId === userId);
    if (!membership || (membership.role !== ROLES.ORG_OWNER && membership.role !== ROLES.ORG_MANAGER)) {
      throw new ApiError("forbidden", "Only organization owners or managers can delete this organization", 403);
    }

    const removedTeamIds = new Set(db.teams.filter((t) => t.organizationId === orgId).map((t) => t.id));
    const removedTaskIds = new Set(db.tasks.filter((t) => t.workspaceId === orgId).map((t) => t.id));

    db.organizations.splice(orgIdx, 1);
    db.memberships = db.memberships.filter((m) => m.organizationId !== orgId);
    db.departments = db.departments.filter((d) => d.organizationId !== orgId);
    db.teams = db.teams.filter((t) => t.organizationId !== orgId);
    db.columns = db.columns.filter((c) => !removedTeamIds.has(c.teamId));
    db.tasks = db.tasks.filter((t) => t.workspaceId !== orgId);
    db.comments = db.comments.filter((c) => !removedTaskIds.has(c.taskId));
    return null;
  });
}
