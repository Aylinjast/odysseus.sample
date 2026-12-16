import { PERSONAL_WORKSPACE_ID, ROLES, WORKSPACE_TYPES } from "./constants";

export const PERSONAL_WORKSPACE = Object.freeze({
  id: PERSONAL_WORKSPACE_ID,
  type: WORKSPACE_TYPES.PERSONAL,
  name: null,
  description: "",
  logoUrl: null,
  role: ROLES.PERSONAL_OWNER,
});

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateInviteCode() {
  let code = "";
  for (let index = 0; index < 4; index += 1) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return `ODY-${code}`;
}

export function createOrganizationRecord({ id, name, description = "", ownerId, logoUrl = null, inviteCode }) {
  return {
    id,
    name: name.trim(),
    description: description.trim(),
    logoUrl,
    ownerId,
    inviteCode: inviteCode ?? generateInviteCode(),
    createdAt: new Date().toISOString(),
  };
}

export function createMembership({ organizationId, userId, role }) {
  return { organizationId, userId, role, joinedAt: new Date().toISOString() };
}

export function toWorkspace(organization, role) {
  const canSeeInvite = role === ROLES.ORG_OWNER || role === ROLES.ORG_MANAGER;
  return {
    id: organization.id,
    type: WORKSPACE_TYPES.ORGANIZATION,
    name: organization.name,
    description: organization.description ?? "",
    logoUrl: organization.logoUrl ?? null,
    role,
    inviteCode: canSeeInvite ? organization.inviteCode : null,
  };
}
