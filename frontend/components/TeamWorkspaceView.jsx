"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { usePermissions, useWorkspace } from "@/context/WorkspaceContext";
import { useToast } from "@/context/ToastContext";
import { useFormatters } from "@/i18n/useFormatters";
import * as organizationService from "@/services/organizationService";
import { WORKSPACE_TYPES } from "@/models/constants";
import { PERMISSIONS } from "@/utils/permissions";
import { getErrorMessageKey } from "@/utils/errors";
import Avatar from "./Avatar";
import Button from "./Button";
import Icon from "./Icon";
import { ConfirmDialog } from "./Modal";
import KanbanBoard from "./KanbanBoard";
import TeamFormModal from "./TeamFormModal";
import TeamMembersModal from "./TeamMembersModal";
import DevRoleSwitcher from "./DevRoleSwitcher";

// Shared Team workspace view supporting both department-nested teams and standalone organization teams.
export default function TeamWorkspaceView({ deptId = null, teamId }) {
  const router = useRouter();
  const t = useTranslations();
  const { activeWorkspace, status: wsStatus } = useWorkspace();
  const { can } = usePermissions();
  const { showToast } = useToast();
  const fmt = useFormatters();

  const [hierarchy, setHierarchy] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editTeamOpen, setEditTeamOpen] = useState(false);
  const [membersModalOpen, setMembersModalOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const isOrg = activeWorkspace.type === WORKSPACE_TYPES.ORGANIZATION;

  useEffect(() => {
    if (wsStatus === "ready" && !isOrg) {
      router.replace("/");
    }
  }, [wsStatus, isOrg, router]);

  // Loads organization hierarchy so team metadata, members, and departments stay in sync.
  const loadHierarchy = useCallback(async () => {
    if (!isOrg) return;
    setLoading(true);
    try {
      const data = await organizationService.getHierarchy(activeWorkspace.id);
      setHierarchy(data);
    } catch (err) {
      showToast(t(getErrorMessageKey(err)), { type: "error" });
    } finally {
      setLoading(false);
    }
  }, [isOrg, activeWorkspace.id, showToast, t]);

  useEffect(() => {
    if (wsStatus === "ready" && isOrg) {
      loadHierarchy();
    }
  }, [wsStatus, isOrg, loadHierarchy]);

  const team = useMemo(
    () => hierarchy?.teams?.find((tm) => tm.id === teamId) ?? null,
    [hierarchy, teamId]
  );

  const department = useMemo(() => {
    const resolvedDeptId = team?.departmentId ?? deptId;
    if (!resolvedDeptId) return null;
    return hierarchy?.departments?.find((d) => d.id === resolvedDeptId) ?? null;
  }, [hierarchy, team?.departmentId, deptId]);

  const assignedMembers = useMemo(() => {
    if (!team || !hierarchy?.members) return [];
    const idSet = new Set(Array.isArray(team.memberIds) ? team.memberIds : []);
    return hierarchy.members.filter((m) => idSet.has(m.userId));
  }, [team, hierarchy]);

  if (!isOrg || loading || !hierarchy) {
    return (
      <div className="page">
        <div className="empty-state">
          <span className="spinner" aria-hidden="true" />
          <span>{t("common.loading")}</span>
        </div>
      </div>
    );
  }

  if (!team) {
    return (
      <div className="page">
        <div className="card">
          <div className="empty-state">
            <p className="empty-state__title">{t("organizations.teamNotFound")}</p>
            <Button variant="secondary" onClick={() => router.replace("/organizations")}>
              {t("common.back")}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const { organization, departments, members } = hierarchy;
  const canEditTeam = can(PERMISSIONS.TEAM_EDIT);

  // Saves edited team details, optional department link, and assigned members.
  const handleEditTeam = async (values) => {
    const updated = await organizationService.updateTeam(team.id, values);
    showToast(t("organizations.teamUpdated"));
    await loadHierarchy();

    const nextDeptId = updated?.departmentId ?? values.departmentId ?? null;
    if (nextDeptId && nextDeptId !== deptId) {
      router.replace(`/organizations/${encodeURIComponent(nextDeptId)}/${encodeURIComponent(team.id)}`);
    } else if (!nextDeptId && deptId) {
      router.replace(`/organizations/teams/${encodeURIComponent(team.id)}`);
    }
  };

  // Persists team member assignments from the dedicated members modal.
  const handleSaveMembers = async (memberIds) => {
    await organizationService.updateTeamMembers({ teamId: team.id, memberIds });
    showToast(t("organizations.teamMembersUpdated"));
    await loadHierarchy();
  };

  // Deletes the active team and navigates back to its parent department or organization.
  const handleDeleteTeam = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await organizationService.deleteTeam(team.id);
      showToast(t("organizations.teamDeleted"));
      setDeleteOpen(false);
      router.replace(
        department ? `/organizations/${encodeURIComponent(department.id)}` : "/organizations"
      );
    } catch (err) {
      showToast(t(getErrorMessageKey(err)), { type: "error" });
      setDeleting(false);
    }
  };

  return (
    <div className="page">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link href="/organizations" className="breadcrumbs__link">
          {organization.name}
        </Link>
        {department && (
          <>
            <Icon name="chevronRight" />
            <Link
              href={`/organizations/${encodeURIComponent(department.id)}`}
              className="breadcrumbs__link"
            >
              {department.name}
            </Link>
          </>
        )}
        <Icon name="chevronRight" />
        <span className="breadcrumbs__current">{team.name}</span>
      </nav>

      <div className="page__header">
        <div>
          <div className="inline-stack" style={{ flexWrap: "wrap" }}>
            <h1 className="page__title">{team.name}</h1>
            {!department && (
              <span className="badge badge--active">{t("organizations.standaloneBadge")}</span>
            )}
          </div>
          {team.description && <p className="page__subtitle">{team.description}</p>}
        </div>

        <div className="page__actions">
          {canEditTeam && (
            <>
              <Button variant="secondary" size="sm" onClick={() => setMembersModalOpen(true)}>
                <Icon name="users" />
                <span>{t("organizations.manageTeamMembers")}</span>
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setEditTeamOpen(true)}>
                <Icon name="edit" />
                <span>{t("organizations.editTeam")}</span>
              </Button>
              <Button variant="danger" size="sm" onClick={() => setDeleteOpen(true)}>
                <Icon name="trash" />
                <span>{t("organizations.deleteTeam")}</span>
              </Button>
            </>
          )}
        </div>
      </div>

      <DevRoleSwitcher />

      <section className="card">
        <div className="card__body team-members-strip">
          <div className="inline-stack" style={{ flexWrap: "wrap" }}>
            <strong>{t("organizations.teamMembers")}</strong>
            <span className="badge">
              {t("organizations.membersCount", { count: fmt.number(assignedMembers.length) })}
            </span>
          </div>

          {assignedMembers.length === 0 ? (
            <p className="text-muted" style={{ fontSize: 13 }}>
              {t("organizations.noTeamMembers")}
            </p>
          ) : (
            <div className="team-members-strip__chips">
              {assignedMembers.map((member) => (
                <div key={member.userId} className="team-member-chip">
                  <Avatar
                    user={{ displayName: member.name, avatarUrl: member.avatarUrl }}
                    size="sm"
                    alt={member.name}
                  />
                  <span>{member.name}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <KanbanBoard team={team} departmentId={team.departmentId} members={members} />

      <TeamFormModal
        open={editTeamOpen}
        team={team}
        defaultDepartmentId={team.departmentId}
        departments={departments}
        members={members}
        onSubmit={handleEditTeam}
        onClose={() => setEditTeamOpen(false)}
      />

      <TeamMembersModal
        open={membersModalOpen}
        team={team}
        members={members}
        onSave={handleSaveMembers}
        onClose={() => setMembersModalOpen(false)}
      />

      <ConfirmDialog
        open={deleteOpen}
        title={t("organizations.deleteTeamConfirmTitle")}
        message={t("organizations.deleteTeamConfirmMessage", { name: team.name })}
        confirmLabel={t("common.delete")}
        danger
        loading={deleting}
        onConfirm={handleDeleteTeam}
        onCancel={() => setDeleteOpen(false)}
      />
    </div>
  );
}
