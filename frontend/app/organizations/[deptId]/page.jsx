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
import { ConfirmDialog } from "@/components/Modal";
import EntityFormModal from "@/components/EntityFormModal";
import HierarchyBreadcrumb from "@/components/HierarchyBreadcrumb";
import DevRoleSwitcher from "@/components/DevRoleSwitcher";

// Level 2 of Organizational Hierarchy: Department view with Edit Department and Full Team CRUD.
export default function DepartmentDetailPage() {
  const params = useParams();
  const router = useRouter();
  const t = useTranslations();
  const { activeWorkspace, status: wsStatus } = useWorkspace();
  const { can } = usePermissions();
  const { showToast } = useToast();

  const deptId = decodeURIComponent(String(params?.deptId ?? ""));
  const isOrg = activeWorkspace.type === WORKSPACE_TYPES.ORGANIZATION;

  const [hierarchy, setHierarchy] = useState(null);
  const [loading, setLoading] = useState(true);

  const [editDeptOpen, setEditDeptOpen] = useState(false);
  const [teamForm, setTeamForm] = useState({ open: false, team: null });
  const [deleteTeamTarget, setDeleteTeamTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (wsStatus === "ready" && !isOrg) {
      router.replace("/");
    }
  }, [wsStatus, isOrg, router]);

  // Loads organization hierarchy to resolve this department and its teams.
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
  if (!department) {
    return (
      <div className="page">
        <div className="card">
          <div className="empty-state">
            <p className="empty-state__title">{t("organizations.departmentNotFound")}</p>
            <Link href="/organizations" className="btn btn--secondary btn--sm">
              {t("common.back")}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const deptTeams = hierarchy.teams.filter((tm) => tm.departmentId === department.id);
  const canEditDept = can(PERMISSIONS.DEPARTMENT_EDIT);
  const canCreateTeam = can(PERMISSIONS.TEAM_CREATE);
  const canEditTeam = can(PERMISSIONS.TEAM_EDIT);

  // Updates the current department's name and description.
  const handleEditDepartment = async (values) => {
    await organizationService.updateDepartment(department.id, values);
    showToast(t("organizations.departmentUpdated"));
    await loadHierarchy();
  };

  // Creates a new team or updates an existing team inside this department.
  const handleSaveTeam = async (values) => {
    if (teamForm.team) {
      await organizationService.updateTeam(teamForm.team.id, values);
      showToast(t("organizations.teamUpdated"));
    } else {
      await organizationService.createTeam({
        orgId: hierarchy.organization.id,
        departmentId: department.id,
        ...values,
      });
      showToast(t("organizations.teamCreated"));
    }
    await loadHierarchy();
  };

  // Deletes the targeted team after confirmation.
  const handleDeleteTeam = async () => {
    if (!deleteTeamTarget || deleting) return;
    setDeleting(true);
    try {
      await organizationService.deleteTeam(deleteTeamTarget.id);
      showToast(t("organizations.teamDeleted"));
      setDeleteTeamTarget(null);
      await loadHierarchy();
    } catch (err) {
      showToast(t(getErrorMessageKey(err)), { type: "error" });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="page">
      <HierarchyBreadcrumb
        items={[
          { label: hierarchy.organization.name, href: "/organizations" },
          { label: department.name },
        ]}
      />

      <div className="page__header">
        <div>
          <h1 className="page__title">{department.name}</h1>
          {department.description && <p className="page__subtitle">{department.description}</p>}
        </div>

        <div className="page__actions">
          {canEditDept && (
            <Button variant="secondary" size="sm" onClick={() => setEditDeptOpen(true)}>
              <Icon name="edit" />
              <span>{t("organizations.editDepartment")}</span>
            </Button>
          )}
          {canCreateTeam && (
            <Button variant="primary" onClick={() => setTeamForm({ open: true, team: null })}>
              <Icon name="plus" />
              <span>{t("organizations.createTeam")}</span>
            </Button>
          )}
        </div>
      </div>

      <DevRoleSwitcher />

      <section className="vertical-stack">
        <h2 className="card__title">{t("organizations.teams")}</h2>

        {deptTeams.length === 0 ? (
          <div className="card">
            <div className="empty-state">
              <p className="empty-state__title">{t("organizations.noTeams")}</p>
              {canCreateTeam && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setTeamForm({ open: true, team: null })}
                >
                  <Icon name="plus" />
                  <span>{t("organizations.createTeam")}</span>
                </Button>
              )}
            </div>
          </div>
        ) : (
          <div className="entity-grid">
            {deptTeams.map((team) => (
              <Link
                key={team.id}
                href={`/organizations/${encodeURIComponent(department.id)}/${encodeURIComponent(team.id)}`}
                className="entity-card"
              >
                <div className="entity-card__head">
                  <div>
                    <h3 className="entity-card__title">{team.name}</h3>
                    {team.description && <p className="entity-card__desc">{team.description}</p>}
                  </div>
                  <div className="entity-card__actions">
                    {canEditTeam && (
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          iconOnly
                          aria-label={t("organizations.editTeam")}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setTeamForm({ open: true, team });
                          }}
                        >
                          <Icon name="edit" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          iconOnly
                          aria-label={t("organizations.deleteTeam")}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setDeleteTeamTarget(team);
                          }}
                        >
                          <Icon name="trash" />
                        </Button>
                      </>
                    )}
                    <Icon name="chevronRight" />
                  </div>
                </div>
                <div className="entity-card__footer">
                  <span className="badge">{t("kanban.title")}</span>
                  <span className="auth-link" style={{ fontSize: 13 }}>
                    {t("organizations.openTeam")}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      <EntityFormModal
        open={editDeptOpen}
        title={t("organizations.editDepartment")}
        nameLabel={t("organizations.departmentName")}
        namePlaceholder={t("organizations.departmentPlaceholder")}
        descriptionLabel={t("organizations.departmentDescription")}
        submitLabel={t("common.save")}
        initialValues={{ name: department.name, description: department.description }}
        onSubmit={handleEditDepartment}
        onClose={() => setEditDeptOpen(false)}
      />

      <EntityFormModal
        open={teamForm.open}
        title={teamForm.team ? t("organizations.editTeam") : t("organizations.createTeam")}
        nameLabel={t("organizations.teamName")}
        namePlaceholder={t("organizations.teamPlaceholder")}
        descriptionLabel={t("organizations.teamDescription")}
        submitLabel={teamForm.team ? t("common.save") : t("common.create")}
        initialValues={
          teamForm.team
            ? { name: teamForm.team.name, description: teamForm.team.description }
            : { name: "", description: "" }
        }
        onSubmit={handleSaveTeam}
        onClose={() => setTeamForm({ open: false, team: null })}
      />

      <ConfirmDialog
        open={Boolean(deleteTeamTarget)}
        title={t("organizations.deleteTeamConfirmTitle")}
        message={
          deleteTeamTarget
            ? t("organizations.deleteTeamConfirmMessage", { name: deleteTeamTarget.name })
            : ""
        }
        confirmLabel={t("common.delete")}
        danger
        loading={deleting}
        onConfirm={handleDeleteTeam}
        onCancel={() => setDeleteTeamTarget(null)}
      />
    </div>
  );
}
