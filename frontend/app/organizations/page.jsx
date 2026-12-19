"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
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
import { ConfirmDialog } from "@/components/Modal";
import EntityFormModal from "@/components/EntityFormModal";
import TeamFormModal from "@/components/TeamFormModal";
import KanbanBoard from "@/components/KanbanBoard";
import ImageUploader from "@/components/ImageUploader";
import DevRoleSwitcher from "@/components/DevRoleSwitcher";

const ASSIGNABLE_ROLES = [
  ROLES.ORG_OWNER,
  ROLES.ORG_MANAGER,
  ROLES.DEPARTMENT_MANAGER,
  ROLES.TEAM_MANAGER,
  ROLES.EMPLOYEE,
];

// Organization Hub: supports optional Departments (0..N), Standalone Teams (0..N), Multi-Member Teams, and direct Org Kanban Board.
export default function OrganizationsPage() {
  const router = useRouter();
  const t = useTranslations();
  const { user } = useAuth();
  const { activeWorkspace, status: wsStatus, refresh: refreshWorkspaces, deleteOrganization } = useWorkspace();
  const { can } = usePermissions();
  const { showToast } = useToast();
  const fmt = useFormatters();

  const [hierarchy, setHierarchy] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("structure");

  const [editOrgOpen, setEditOrgOpen] = useState(false);
  const [deptForm, setDeptForm] = useState({ open: false, department: null });
  const [teamForm, setTeamForm] = useState({ open: false, team: null });
  const [deleteDeptTarget, setDeleteDeptTarget] = useState(null);
  const [deleteTeamTarget, setDeleteTeamTarget] = useState(null);
  const [deleteOrgOpen, setDeleteOrgOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const isOrg = activeWorkspace.type === WORKSPACE_TYPES.ORGANIZATION;

  useEffect(() => {
    if (wsStatus === "ready" && !isOrg) {
      router.replace("/");
    }
  }, [wsStatus, isOrg, router]);

  // Loads the active organization's hierarchy (departments, teams with memberIds, and members).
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

  const standaloneTeams = useMemo(
    () => (hierarchy?.teams ?? []).filter((tm) => !tm.departmentId),
    [hierarchy?.teams]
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
  const canCreateDept = can(PERMISSIONS.DEPARTMENT_CREATE);
  const canEditDept = can(PERMISSIONS.DEPARTMENT_EDIT);
  const canCreateTeam = can(PERMISSIONS.TEAM_CREATE);
  const canEditTeam = can(PERMISSIONS.TEAM_EDIT);
  const canEditOrg = can(PERMISSIONS.ORG_EDIT);
  const canSeeInvite = can(PERMISSIONS.ORG_INVITE);
  const canManageMembers = can(PERMISSIONS.MEMBERS_MANAGE);

  // Copies the organization invite code to the clipboard with graceful fallback.
  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(organization.inviteCode);
      showToast(t("organizations.inviteCodeCopied"));
    } catch {
      showToast(organization.inviteCode);
    }
  };

  // Persists a new or cleared organization logo and syncs the sidebar workspace switcher.
  const handleLogoSave = async (logoUrl) => {
    await organizationService.updateOrganization(organization.id, { logoUrl });
    await Promise.all([loadHierarchy(), refreshWorkspaces()]);
    showToast(t("organizations.logoUpdated"));
  };

  // Saves edited organization name and description.
  const handleEditOrganization = async (values) => {
    await organizationService.updateOrganization(organization.id, values);
    await Promise.all([loadHierarchy(), refreshWorkspaces()]);
    showToast(t("organizations.organizationUpdated"));
  };

  // Creates a new department or updates an existing department.
  const handleSaveDepartment = async (values) => {
    if (deptForm.department) {
      await organizationService.updateDepartment(deptForm.department.id, values);
      showToast(t("organizations.departmentUpdated"));
    } else {
      await organizationService.createDepartment({ orgId: organization.id, ...values });
      showToast(t("organizations.departmentCreated"));
    }
    await loadHierarchy();
  };

  // Creates a standalone or department-linked team with optional members, or updates an existing team.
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

  // Deletes the targeted department after confirmation.
  const handleDeleteDepartment = async () => {
    if (!deleteDeptTarget || deleting) return;
    setDeleting(true);
    try {
      await organizationService.deleteDepartment(deleteDeptTarget.id);
      showToast(t("organizations.departmentDeleted"));
      setDeleteDeptTarget(null);
      await loadHierarchy();
    } catch (err) {
      showToast(t(getErrorMessageKey(err)), { type: "error" });
    } finally {
      setDeleting(false);
    }
  };

  // Deletes the targeted standalone team after confirmation.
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

  // Deletes the active organization and returns to the personal dashboard.
  const handleDeleteOrg = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await deleteOrganization(organization.id);
      showToast(t("organizations.orgDeleted"));
      setDeleteOrgOpen(false);
      router.replace("/");
    } catch (err) {
      showToast(t(getErrorMessageKey(err)), { type: "error" });
      setDeleting(false);
    }
  };

  // Updates an organization member's RBAC role.
  const handleRoleChange = async (targetUserId, newRole) => {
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
    }
  };

  return (
    <div className="page">
      <div className="page__header">
        <div>
          <h1 className="page__title">{organization.name}</h1>
          <p className="page__subtitle">{t("organizations.overview")}</p>
        </div>

        <div className="page__actions">
          {canEditOrg && (
            <>
              <Button variant="secondary" size="sm" onClick={() => setEditOrgOpen(true)}>
                <Icon name="edit" />
                <span>{t("organizations.editOrganization")}</span>
              </Button>
              <Button variant="danger" size="sm" onClick={() => setDeleteOrgOpen(true)}>
                <Icon name="trash" />
                <span>{t("organizations.deleteOrganization")}</span>
              </Button>
            </>
          )}
          {canCreateTeam && (
            <Button variant="secondary" onClick={() => setTeamForm({ open: true, team: null })}>
              <Icon name="plus" />
              <span>{t("organizations.createStandaloneTeam")}</span>
            </Button>
          )}
          {canCreateDept && (
            <Button variant="primary" onClick={() => setDeptForm({ open: true, department: null })}>
              <Icon name="plus" />
              <span>{t("organizations.createDepartment")}</span>
            </Button>
          )}
        </div>
      </div>

      <DevRoleSwitcher />

      <section className="card">
        <div className="card__body org-overview-card">
          <div className="org-overview-card__identity">
            <div className="org-logo-box">
              {organization.logoUrl ? (
                <img src={organization.logoUrl} alt={organization.name} />
              ) : (
                <Icon name="building" />
              )}
            </div>
            <div className="vertical-stack" style={{ gap: 6 }}>
              <div>
                <strong>{organization.name}</strong>
                {organization.description && (
                  <p className="text-secondary" style={{ fontSize: 13 }}>
                    {organization.description}
                  </p>
                )}
              </div>
              {canEditOrg && (
                <ImageUploader
                  scope="logo"
                  hasImage={Boolean(organization.logoUrl)}
                  uploadLabel={t("organizations.changeLogo")}
                  removeLabel={t("organizations.removeLogo")}
                  onUploaded={handleLogoSave}
                  onRemoved={() => handleLogoSave(null)}
                />
              )}
            </div>
          </div>

          {canSeeInvite && organization.inviteCode && (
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
      </section>

      <div className="org-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "structure"}
          className={`org-tabs__btn ${activeTab === "structure" ? "org-tabs__btn--active" : ""}`}
          onClick={() => setActiveTab("structure")}
        >
          <Icon name="building" />
          <span>{t("organizations.tabStructure")}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "board"}
          className={`org-tabs__btn ${activeTab === "board" ? "org-tabs__btn--active" : ""}`}
          onClick={() => setActiveTab("board")}
        >
          <Icon name="check" />
          <span>{t("organizations.tabOrgBoard")}</span>
        </button>
      </div>

      {activeTab === "board" ? (
        <section className="vertical-stack">
          <div>
            <h2 className="card__title">{t("organizations.orgBoardTitle")}</h2>
            <p className="text-secondary" style={{ fontSize: 13 }}>
              {t("organizations.orgBoardHint")}
            </p>
          </div>
          <KanbanBoard organization={organization} members={members} />
        </section>
      ) : (
        <>
          <section className="vertical-stack">
            <div className="page__header">
              <div className="inline-stack">
                <h2 className="card__title">{t("organizations.departments")}</h2>
                <span className="badge">{fmt.number(departments.length)}</span>
              </div>
              {canCreateDept && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setDeptForm({ open: true, department: null })}
                >
                  <Icon name="plus" />
                  <span>{t("organizations.createDepartment")}</span>
                </Button>
              )}
            </div>

            {departments.length === 0 ? (
              <div className="card">
                <div className="empty-state">
                  <p className="empty-state__title">{t("organizations.noDepartments")}</p>
                  <p className="text-secondary" style={{ fontSize: 13 }}>
                    {t("organizations.noDepartmentsHint")}
                  </p>
                  <div className="inline-stack" style={{ flexWrap: "wrap", justifyContent: "center" }}>
                    {canCreateDept && (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => setDeptForm({ open: true, department: null })}
                      >
                        <Icon name="plus" />
                        <span>{t("organizations.createDepartment")}</span>
                      </Button>
                    )}
                    <Button variant="secondary" size="sm" onClick={() => setActiveTab("board")}>
                      <Icon name="check" />
                      <span>{t("organizations.tabOrgBoard")}</span>
                    </Button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="entity-grid">
                {departments.map((dept) => {
                  const deptTeamsCount = teams.filter((tm) => tm.departmentId === dept.id).length;
                  return (
                    <Link
                      key={dept.id}
                      href={`/organizations/${encodeURIComponent(dept.id)}`}
                      className="entity-card"
                    >
                      <div className="entity-card__head">
                        <div>
                          <h3 className="entity-card__title">{dept.name}</h3>
                          {dept.description && <p className="entity-card__desc">{dept.description}</p>}
                        </div>
                        <div className="entity-card__actions">
                          {canEditDept && (
                            <>
                              <Button
                                variant="ghost"
                                size="sm"
                                iconOnly
                                aria-label={t("organizations.editDepartment")}
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setDeptForm({ open: true, department: dept });
                                }}
                              >
                                <Icon name="edit" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                iconOnly
                                aria-label={t("organizations.deleteDepartment")}
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setDeleteDeptTarget(dept);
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
                          {t("organizations.teamsCount", { count: fmt.number(deptTeamsCount) })}
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>

          <section className="vertical-stack">
            <div className="page__header">
              <div>
                <div className="inline-stack">
                  <h2 className="card__title">{t("organizations.standaloneTeams")}</h2>
                  <span className="badge">{fmt.number(standaloneTeams.length)}</span>
                </div>
                <p className="text-secondary" style={{ fontSize: 13 }}>
                  {t("organizations.standaloneTeamsHint")}
                </p>
              </div>
              {canCreateTeam && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setTeamForm({ open: true, team: null })}
                >
                  <Icon name="plus" />
                  <span>{t("organizations.createStandaloneTeam")}</span>
                </Button>
              )}
            </div>

            {standaloneTeams.length === 0 ? (
              <div className="card">
                <div className="empty-state">
                  <p className="empty-state__title">{t("organizations.noStandaloneTeams")}</p>
                  {canCreateTeam && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setTeamForm({ open: true, team: null })}
                    >
                      <Icon name="plus" />
                      <span>{t("organizations.createStandaloneTeam")}</span>
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              <div className="entity-grid">
                {standaloneTeams.map((team) => {
                  const teamMemberObjs = (team.memberIds ?? [])
                    .map((uid) => membersById[uid])
                    .filter(Boolean);
                  return (
                    <Link
                      key={team.id}
                      href={`/organizations/teams/${encodeURIComponent(team.id)}`}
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

          <section className="card">
            <div className="card__header">
              <h2 className="card__title">{t("organizations.members")}</h2>
              <span className="badge">{fmt.number(members.length)}</span>
            </div>
            <div className="card__body">
              {members.length === 0 ? (
                <p className="text-muted">{t("organizations.noMembers")}</p>
              ) : (
                members.map((member) => {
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

                      {canManageMembers && !isSelf ? (
                        <div className="member-row__role-select">
                          <select
                            className="select"
                            aria-label={t("organizations.changeRole")}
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
        </>
      )}

      <EntityFormModal
        open={editOrgOpen}
        title={t("organizations.editOrganization")}
        nameLabel={t("organizations.organizationName")}
        descriptionLabel={t("organizations.organizationDescription")}
        submitLabel={t("common.save")}
        initialValues={{ name: organization.name, description: organization.description }}
        onSubmit={handleEditOrganization}
        onClose={() => setEditOrgOpen(false)}
      />

      <EntityFormModal
        open={deptForm.open}
        title={
          deptForm.department
            ? t("organizations.editDepartment")
            : t("organizations.createDepartment")
        }
        nameLabel={t("organizations.departmentName")}
        namePlaceholder={t("organizations.departmentPlaceholder")}
        descriptionLabel={t("organizations.departmentDescription")}
        submitLabel={deptForm.department ? t("common.save") : t("common.create")}
        allowCreateAnother={!deptForm.department}
        initialValues={
          deptForm.department
            ? { name: deptForm.department.name, description: deptForm.department.description }
            : { name: "", description: "" }
        }
        onSubmit={handleSaveDepartment}
        onClose={() => setDeptForm({ open: false, department: null })}
      />

      <TeamFormModal
        open={teamForm.open}
        team={teamForm.team}
        defaultDepartmentId={null}
        departments={departments}
        members={members}
        onSubmit={handleSaveTeam}
        onClose={() => setTeamForm({ open: false, team: null })}
      />

      <ConfirmDialog
        open={Boolean(deleteDeptTarget)}
        title={t("organizations.deleteDeptConfirmTitle")}
        message={
          deleteDeptTarget
            ? t("organizations.deleteDeptConfirmMessage", { name: deleteDeptTarget.name })
            : ""
        }
        confirmLabel={t("common.delete")}
        danger
        loading={deleting}
        onConfirm={handleDeleteDepartment}
        onCancel={() => setDeleteDeptTarget(null)}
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

      <ConfirmDialog
        open={deleteOrgOpen}
        title={t("organizations.deleteOrgConfirmTitle")}
        message={t("organizations.deleteOrgConfirmMessage", { name: organization.name })}
        confirmLabel={t("organizations.deleteOrganization")}
        danger
        loading={deleting}
        onConfirm={handleDeleteOrg}
        onCancel={() => setDeleteOrgOpen(false)}
      />
    </div>
  );
}
