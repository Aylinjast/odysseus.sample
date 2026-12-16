"use client";

import { useTranslations } from "next-intl";
import { ROLES, WORKSPACE_TYPES } from "@/models/constants";
import { useWorkspace } from "@/context/WorkspaceContext";
import Button from "./Button";

const ORG_ROLES = [
  ROLES.ORG_OWNER,
  ROLES.ORG_MANAGER,
  ROLES.DEPARTMENT_MANAGER,
  ROLES.TEAM_MANAGER,
  ROLES.EMPLOYEE,
];

// Live RBAC preview bar inside organization screens so every role's permissions can be verified immediately.
export default function DevRoleSwitcher() {
  const t = useTranslations();
  const { activeWorkspace, devRoleOverride, setDevRoleOverride } = useWorkspace();

  if (activeWorkspace.type !== WORKSPACE_TYPES.ORGANIZATION) return null;

  return (
    <div className="dev-role-bar" role="region" aria-label={t("organizations.devRoleTitle")}>
      <span className="dev-role-bar__label">{t("organizations.devRoleTitle")}</span>

      <div className="dev-role-bar__controls">
        <select
          className="select"
          style={{ height: 30, fontSize: 13 }}
          aria-label={t("organizations.devRoleTitle")}
          value={activeWorkspace.role}
          onChange={(e) => setDevRoleOverride(e.target.value)}
        >
          {ORG_ROLES.map((roleKey) => (
            <option key={roleKey} value={roleKey}>
              {t(`workspace.roles.${roleKey}`)}
            </option>
          ))}
        </select>

        {devRoleOverride && (
          <Button variant="ghost" size="sm" onClick={() => setDevRoleOverride(null)}>
            {t("organizations.devRoleReset")}
          </Button>
        )}
      </div>
    </div>
  );
}
