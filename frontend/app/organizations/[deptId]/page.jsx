"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { usePermissions, useWorkspace } from "@/context/WorkspaceContext";
import { useToast } from "@/context/ToastContext";
import { useFormatters } from "@/i18n/useFormatters";
import * as organizationService from "@/services/organizationService";
import { WORKSPACE_TYPES } from "@/models/constants";
import { PERMISSIONS } from "@/utils/permissions";
import { getErrorMessageKey } from "@/utils/errors";
import Avatar from "@/components/Avatar";
import Button from "@/components/Button";
import Icon from "@/components/Icon";
import { ConfirmDialog } from "@/components/Modal";
import EntityFormModal from "@/components/EntityFormModal";
import TeamFormModal from "@/components/TeamFormModal";
import DevRoleSwitcher from "@/components/DevRoleSwitcher";

// Department detail view supporting multiple teams (0..N), multi-member assignment, and Save & Add Another.
export default function DepartmentPage() {
  const params = useParams();
  const router = useRouter();
  const t = useTranslations();
  const { activeWorkspace, status: wsStatus } = useWorkspace();
  const { can } = usePermissions();
  const { showToast } = useToast();
  const fmt = useFormatters();

  const deptId = params?.deptId ? decodeURIComponent(String(params.deptId)) : "";

  const [hierarchy, setHierarchy] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editDeptOpen, setEditDeptOpen] = useState(false);
  const [teamForm, setTeamForm] = useState({ open: false, team: null });
  const [deleteDeptOpen, setDeleteDeptOpen] = useState(false);
  const [deleteTeamTarget, setDeleteTeamTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const isOrg = activeWorkspace.type === WORKSPACE_TYPES.ORGANIZATION;

  useEffect(() => {
    if (wsStatus === "ready" && !isOrg) {
      router.replace("/");
    }
  }, [wsStatus, isOrg, router]);

  // Loads hierarchy data for the active organization.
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

  const membersById = useMemo(
    () => Object.fromEntries((hierarchy?.members ?? []).map((m) => [m.userId, m])),
    [hierarchy?.members]
  );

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

  const { organization, departments, teams, members } = hierarchy;
  const department = departments.find((d) => d.id === deptId);

  if (!department) {
    return (
      <div className="page">
        <div className="card">
          <div className="empty-state">
            <p className="empty-state__title">{t("organizations.departmentNotFound")}</p>
            <Button variant="secondary" onClick={() => router.replace("/organizations")}>
              {t("common.back")}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const deptTeams = teams.filter((tm) => tm.departmentId === department.id);
  const canEditDept = can(PERMISSIONS.DEPARTMENT_EDIT);
  const canCreateTeam = can(PERMISSIONS.TEAM_CREATE);
  const canEditTeam = can(PERMISSIONS.TEAM_EDIT);

  // Updates department name and description.
  const handleEditDepartment = async (values) => {
    await organizationService.updateDepartment(department.id, values);
    showToast(t("organizations.departmentUpdated"));
    await loadHierarchy();
  };

  // Creates a new team inside this department (or updates an existing team).
  const handleSaveTeam = async (values) => {
    if (teamForm.team) {
      await organizationService.updateTeam(teamForm.team.id, values);
      showToast(t("organizations.teamUpdated"));
    } else {
      await organizationService.createTeam({
        orgId: organization.id,
        departmentId: values.departmentId,
        name: values.name,
        description: values.description,
        memberIds: values.memberIds,
      });
      showToast(t("organizations.teamCreated"));
    }
    await loadHierarchy();
  };

  // Deletes this department and returns to the organization overview.
  const handleDeleteDepartment = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await organizationService.deleteDepartment(department.id);
      showToast(t("organizations.departmentDeleted"));
      setDeleteDeptOpen(false);
      router.replace("/organizations");
    } catch (err) {
      showToast(t(getErrorMessageKey(err)), { type: "error" });
      setDeleting(false);
    }
  };

  // Deletes a team within this department after confirmation.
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
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link href="/organizations" className="breadcrumbs__link">
          {organization.name}
        </Link>
        <Icon name="chevronRight" />
        <span className="breadcrumbs__current">{department.name}</span>
      </nav>

      <div className="page__header">
        <div>
          <h1 className="page__title">{department.name}</h1>
          {department.description && <p className="page__subtitle">{department.description}</p>}
        </div>

        <div className="page__actions">
          {canEditDept && (
            <>
              <Button variant="secondary" size="sm" onClick={() => setEditDeptOpen(true)}>
                <Icon name="edit" />
                <span>{t("organizations.editDepartment")}</span>
              </Button>
              <Button variant="danger" size="sm" onClick={() => setDeleteDeptOpen(true)}>
                <Icon name="trash" />
                <span>{t("organizations.deleteDepartment")}</span>
              </Button>
            </>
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
        <div className="page__header">
          <div className="inline-stack">
            <h2 className="card__title">{t("organizations.teams")}</h2>
            <span className="badge">{fmt.number(deptTeams.length)}</span>
          </div>
        </div>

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
            {deptTeams.map((team) => {
              const teamMemberObjs = (team.memberIds ?? [])
                .map((uid) => membersById[uid])
                .filter(Boolean);
              return (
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
                    <span className="badge">
                      {t("organizations.membersCount", { count: fmt.number(teamMemberObjs.length) })}
                    </span>
                    {teamMemberObjs.length > 0 && (
                      <div className="avatar-stack">
                        {teamMemberObjs.slice(0, 4).map((m) => (
                          <Avatar
                            key={m.userId}
                            user={{ displayName: m.name, avatarUrl: m.avatarUrl }}
                            size="sm"
                            alt={m.name}
                          />
                        ))}
                        {teamMemberObjs.length > 4 && (
                          <span className="badge">+{fmt.number(teamMemberObjs.length - 4)}</span>
                        )}
                      </div>
                    )}
                  </div>
                </Link>
              );
            })}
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

      <TeamFormModal
        open={teamForm.open}
        team={teamForm.team}
        defaultDepartmentId={department.id}
        departments={departments}
        members={members}
        onSubmit={handleSaveTeam}
        onClose={() => setTeamForm({ open: false, team: null })}
      />

      <ConfirmDialog
        open={deleteDeptOpen}
        title={t("organizations.deleteDeptConfirmTitle")}
        message={t("organizations.deleteDeptConfirmMessage", { name: department.name })}
        confirmLabel={t("common.delete")}
        danger
        loading={deleting}
        onConfirm={handleDeleteDepartment}
        onCancel={() => setDeleteDeptOpen(false)}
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
