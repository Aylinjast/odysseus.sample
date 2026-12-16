"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useAuth } from "@/context/AuthContext";
import { usePermissions, useWorkspace } from "@/context/WorkspaceContext";
import { useToast } from "@/context/ToastContext";
import { useFormatters } from "@/i18n/useFormatters";
import * as organizationService from "@/services/organizationService";
import { ROLES, WORKSPACE_TYPES } from "@/models/constants";
import { PERMISSIONS } from "@/utils/permissions";
import { getErrorMessageKey } from "@/utils/errors";
import Avatar from "@/components/Avatar";
import Button from "@/components/Button";
import Icon from "@/components/Icon";
import DevRoleSwitcher from "@/components/DevRoleSwitcher";

const ASSIGNABLE_ROLES = [
  ROLES.ORG_OWNER,
  ROLES.ORG_MANAGER,
  ROLES.DEPARTMENT_MANAGER,
  ROLES.TEAM_MANAGER,
  ROLES.EMPLOYEE,
];

// Dedicated User Management page for organization owners/managers with search, role filter, and live role editor.
export default function UsersManagementPage() {
  const router = useRouter();
  const t = useTranslations();
  const { user } = useAuth();
  const { activeWorkspace, status: wsStatus, refresh: refreshWorkspaces } = useWorkspace();
  const { can } = usePermissions();
  const { showToast } = useToast();
  const fmt = useFormatters();

  const [hierarchy, setHierarchy] = useState(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [updatingUserId, setUpdatingUserId] = useState(null);

  const isOrg = activeWorkspace.type === WORKSPACE_TYPES.ORGANIZATION;
  const canManageUsers = isOrg && can(PERMISSIONS.USERS_MANAGE);

  useEffect(() => {
    if (wsStatus === "ready" && !canManageUsers) {
      router.replace("/");
    }
  }, [wsStatus, canManageUsers, router]);

  // Loads organization details and member directory.
  const loadHierarchy = useCallback(async () => {
    if (!canManageUsers) return;
    setLoading(true);
    try {
      const data = await organizationService.getHierarchy(activeWorkspace.id);
      setHierarchy(data);
    } catch (err) {
      showToast(t(getErrorMessageKey(err)), { type: "error" });
    } finally {
      setLoading(false);
    }
  }, [canManageUsers, activeWorkspace.id, showToast, t]);

  useEffect(() => {
    if (wsStatus === "ready" && canManageUsers) {
      loadHierarchy();
    }
  }, [wsStatus, canManageUsers, loadHierarchy]);

  const members = hierarchy?.members ?? [];

  const filteredMembers = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return members.filter((member) => {
      if (roleFilter !== "all" && member.role !== roleFilter) return false;
      if (!needle) return true;
      return (
        member.name.toLowerCase().includes(needle) ||
        (member.email || "").toLowerCase().includes(needle)
      );
    });
  }, [members, query, roleFilter]);

  if (!canManageUsers || loading || !hierarchy) {
    return (
      <div className="page">
        <div className="empty-state">
          <span className="spinner" aria-hidden="true" />
          <span>{t("common.loading")}</span>
        </div>
      </div>
    );
  }

  const { organization } = hierarchy;

  // Copies the invite code so managers can onboard new teammates quickly.
  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(organization.inviteCode);
      showToast(t("organizations.inviteCodeCopied"));
    } catch {
      showToast(organization.inviteCode);
    }
  };

  // Persists a role update while locking the selector against duplicate requests.
  const handleRoleChange = async (targetUserId, newRole) => {
    if (updatingUserId) return;
    setUpdatingUserId(targetUserId);
    try {
      await organizationService.updateMemberRole({
        orgId: organization.id,
        userId: targetUserId,
        role: newRole,
      });
      showToast(t("organizations.roleUpdated"));
      await Promise.all([loadHierarchy(), refreshWorkspaces()]);
    } catch (err) {
      showToast(t(getErrorMessageKey(err)), { type: "error" });
    } finally {
      setUpdatingUserId(null);
    }
  };

  return (
    <div className="page">
      <div className="page__header">
        <div>
          <h1 className="page__title">{t("navigation.userManagement")}</h1>
          <p className="page__subtitle">{t("organizations.usersSubtitle")}</p>
        </div>

        {organization.inviteCode && (
          <div className="invite-box">
            <span className="text-secondary" style={{ fontSize: 12 }}>
              {t("organizations.inviteCode")}:
            </span>
            <span className="invite-box__code ltr-isolate">{organization.inviteCode}</span>
            <Button variant="secondary" size="sm" onClick={handleCopyInvite}>
              {t("organizations.copyInviteCode")}
            </Button>
          </div>
        )}
      </div>

      <DevRoleSwitcher />

      <section className="filter-bar">
        <div className="filter-bar__search">
          <span className="filter-bar__search-icon">
            <Icon name="search" />
          </span>
          <input
            type="text"
            className="input filter-bar__search-input"
            placeholder={t("organizations.memberSearchPlaceholder")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <select
          className="select filter-bar__control"
          aria-label={t("organizations.changeRole")}
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
        >
          <option value="all">{t("organizations.allRoles")}</option>
          {ASSIGNABLE_ROLES.map((r) => (
            <option key={r} value={r}>
              {t(`workspace.roles.${r}`)}
            </option>
          ))}
        </select>
      </section>

      <section className="card">
        <div className="card__header">
          <h2 className="card__title">{t("organizations.members")}</h2>
          <span className="badge">{fmt.number(filteredMembers.length)}</span>
        </div>

        <div className="card__body">
          {filteredMembers.length === 0 ? (
            <div className="empty-state">
              <p className="empty-state__title">{t("organizations.noMatchingMembers")}</p>
            </div>
          ) : (
            filteredMembers.map((member) => {
              const isSelf = member.userId === user?.id;
              return (
                <div key={member.userId} className="member-row">
                  <div className="member-row__info">
                    <Avatar user={{ displayName: member.name, avatarUrl: member.avatarUrl }} />
                    <div>
                      <div className="inline-stack">
                        <strong>{member.name}</strong>
                        {isSelf && <span className="badge">{t("organizations.youBadge")}</span>}
                      </div>
                      {member.email && (
                        <div className="text-secondary ltr-isolate" style={{ fontSize: 12 }}>
                          {member.email}
                        </div>
                      )}
                    </div>
                  </div>

                  {!isSelf ? (
                    <div className="member-row__role-select">
                      <select
                        className="select"
                        aria-label={t("organizations.changeRole")}
                        disabled={updatingUserId === member.userId}
                        value={member.role}
                        onChange={(e) => handleRoleChange(member.userId, e.target.value)}
                      >
                        {ASSIGNABLE_ROLES.map((r) => (
                          <option key={r} value={r}>
                            {t(`workspace.roles.${r}`)}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <span className="badge">{t(`workspace.roles.${member.role}`)}</span>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
