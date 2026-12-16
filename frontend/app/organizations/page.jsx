"use client";

import { useCallback, useEffect, useState } from "react";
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
import ImageUploader from "@/components/ImageUploader";
import DevRoleSwitcher from "@/components/DevRoleSwitcher";

const ASSIGNABLE_ROLES = [
  ROLES.ORG_OWNER,
  ROLES.ORG_MANAGER,
  ROLES.DEPARTMENT_MANAGER,
  ROLES.TEAM_MANAGER,
  ROLES.EMPLOYEE,
];

// Level 1 of Organizational Hierarchy: Full CRUD for Organization & Departments + Member Roles.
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

  const [editOrgOpen, setEditOrgOpen] = useState(false);
  const [deptForm, setDeptForm] = useState({ open: false, department: null });
  const [deleteDeptTarget, setDeleteDeptTarget] = useState(null);
  const [deleteOrgOpen, setDeleteOrgOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const isOrg = activeWorkspace.type === WORKSPACE_TYPES.ORGANIZATION;

  useEffect(() => {
    if (wsStatus === "ready" && !isOrg) {
      router.replace("/");
    }
  }, [wsStatus, isOrg, router]);

  // Loads the active organization's hierarchy (departments, teams, and members).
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

  const { organization, departments, teams, members } = hierarchy;
  const canCreateDept = can(PERMISSIONS.DEPARTMENT_CREATE);
  const canEditDept = can(PERMISSIONS.DEPARTMENT_EDIT);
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

  // Deletes the targeted department after user confirmation.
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

  // Updates an organization member's role.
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

      <section className="vertical-stack">
        <div className="page__header">
          <h2 className="card__title">{t("organizations.departments")}</h2>
        </div>

        {departments.length === 0 ? (
          <div className="card">
            <div className="empty-state">
              <p className="empty-state__title">{t("organizations.noDepartments")}</p>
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
        initialValues={
          deptForm.department
            ? { name: deptForm.department.name, description: deptForm.department.description }
            : { name: "", description: "" }
        }
        onSubmit={handleSaveDepartment}
        onClose={() => setDeptForm({ open: false, department: null })}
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
