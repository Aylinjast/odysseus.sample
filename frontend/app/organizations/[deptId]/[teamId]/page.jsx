"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { usePermissions, useWorkspace } from "@/context/WorkspaceContext";
import { useToast } from "@/context/ToastContext";
import * as organizationService from "@/services/organizationService";
import { WORKSPACE_TYPES } from "@/models/constants";
import { PERMISSIONS } from "@/utils/permissions";
import { getErrorMessageKey } from "@/utils/errors";
import Button from "@/components/Button";
import Icon from "@/components/Icon";
import EntityFormModal from "@/components/EntityFormModal";
import HierarchyBreadcrumb from "@/components/HierarchyBreadcrumb";
import DevRoleSwitcher from "@/components/DevRoleSwitcher";
import KanbanBoard from "@/components/KanbanBoard";

// Level 3 of Organizational Hierarchy: Team workspace with Edit Team + interactive Kanban Board.
export default function TeamBoardPage() {
  const params = useParams();
  const router = useRouter();
  const t = useTranslations();
  const { activeWorkspace, status: wsStatus } = useWorkspace();
  const { can } = usePermissions();
  const { showToast } = useToast();

  const deptId = decodeURIComponent(String(params?.deptId ?? ""));
  const teamId = decodeURIComponent(String(params?.teamId ?? ""));
  const isOrg = activeWorkspace.type === WORKSPACE_TYPES.ORGANIZATION;

  const [hierarchy, setHierarchy] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editTeamOpen, setEditTeamOpen] = useState(false);

  useEffect(() => {
    if (wsStatus === "ready" && !isOrg) {
      router.replace("/");
    }
  }, [wsStatus, isOrg, router]);

  // Loads organization hierarchy to verify department/team membership and member directory.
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

  const department = hierarchy.departments.find((d) => d.id === deptId);
  const team = hierarchy.teams.find((tm) => tm.id === teamId && tm.departmentId === deptId);

  if (!department || !team) {
    return (
      <div className="page">
        <div className="card">
          <div className="empty-state">
            <p className="empty-state__title">{t("organizations.teamNotFound")}</p>
            <Link href="/organizations" className="btn btn--secondary btn--sm">
              {t("common.back")}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const canEditTeam = can(PERMISSIONS.TEAM_EDIT);

  // Saves edited team name and description.
  const handleEditTeam = async (values) => {
    await organizationService.updateTeam(team.id, values);
    showToast(t("organizations.teamUpdated"));
    await loadHierarchy();
  };

  return (
    <div className="page">
      <HierarchyBreadcrumb
        items={[
          { label: hierarchy.organization.name, href: "/organizations" },
          { label: department.name, href: `/organizations/${encodeURIComponent(department.id)}` },
          { label: team.name },
        ]}
      />

      <div className="page__header">
        <div>
          <h1 className="page__title">{team.name}</h1>
          {team.description && <p className="page__subtitle">{team.description}</p>}
        </div>

        {canEditTeam && (
          <div className="page__actions">
            <Button variant="secondary" size="sm" onClick={() => setEditTeamOpen(true)}>
              <Icon name="edit" />
              <span>{t("organizations.editTeam")}</span>
            </Button>
          </div>
        )}
      </div>

      <DevRoleSwitcher />

      <KanbanBoard team={team} departmentId={department.id} members={hierarchy.members} />

      <EntityFormModal
        open={editTeamOpen}
        title={t("organizations.editTeam")}
        nameLabel={t("organizations.teamName")}
        namePlaceholder={t("organizations.teamPlaceholder")}
        descriptionLabel={t("organizations.teamDescription")}
        submitLabel={t("common.save")}
        initialValues={{ name: team.name, description: team.description }}
        onSubmit={handleEditTeam}
        onClose={() => setEditTeamOpen(false)}
      />
    </div>
  );
}
