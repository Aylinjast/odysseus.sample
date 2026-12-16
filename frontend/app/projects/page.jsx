"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { useAuth } from "@/context/AuthContext";
import { usePermissions, useWorkspace } from "@/context/WorkspaceContext";
import { useToast } from "@/context/ToastContext";
import { useFormatters } from "@/i18n/useFormatters";
import * as projectService from "@/services/projectService";
import { WORKSPACE_TYPES } from "@/models/constants";
import { PERMISSIONS } from "@/utils/permissions";
import { getErrorMessageKey } from "@/utils/errors";
import Button from "@/components/Button";
import Icon from "@/components/Icon";
import { ConfirmDialog } from "@/components/Modal";
import ProjectFormModal from "@/components/ProjectFormModal";
import TaskFormModal from "@/components/TaskFormModal";

const PROJECT_STATUSES = ["planning", "active", "onHold", "completed"];

// Full Projects workspace: KPIs, filters, live task progress bars, project CRUD, and quick task creation.
export default function ProjectsPage() {
  const t = useTranslations();
  const { user } = useAuth();
  const { activeWorkspace } = useWorkspace();
  const { can } = usePermissions();
  const { showToast } = useToast();
  const fmt = useFormatters();

  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [formState, setFormState] = useState({ open: false, project: null });
  const [taskModalProject, setTaskModalProject] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const isOrg = activeWorkspace.type === WORKSPACE_TYPES.ORGANIZATION;
  const canCreate = can(PERMISSIONS.TASK_CREATE);
  const canManageProject = (proj) =>
    !isOrg || proj.createdBy === user?.id || can(PERMISSIONS.TEAM_EDIT);

  // Loads projects with server-computed task counts for the active workspace.
  const loadProjects = useCallback(async () => {
    setLoading(true);
    try {
      const list = await projectService.listProjects({ workspaceId: activeWorkspace.id });
      setProjects(Array.isArray(list) ? list : []);
    } catch (err) {
      showToast(t(getErrorMessageKey(err)), { type: "error" });
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace.id, showToast, t]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const kpi = useMemo(() => {
    const total = projects.length;
    const active = projects.filter((p) => p.status === "active").length;
    const completed = projects.filter((p) => p.status === "completed").length;
    const avgProgress =
      total > 0
        ? Math.round(projects.reduce((sum, p) => sum + (Number(p.progress) || 0), 0) / total)
        : 0;
    return { total, active, completed, avgProgress };
  }, [projects]);

  const hasFilters = Boolean(query.trim() || statusFilter !== "all");

  const filteredProjects = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return projects.filter((proj) => {
      if (statusFilter !== "all" && proj.status !== statusFilter) return false;
      if (!needle) return true;
      return (
        proj.name.toLowerCase().includes(needle) ||
        (proj.description || "").toLowerCase().includes(needle)
      );
    });
  }, [projects, query, statusFilter]);

  // Saves a newly created or edited project and reloads counts.
  const handleSaveProject = async (values) => {
    if (formState.project) {
      await projectService.updateProject(formState.project.id, values);
      showToast(t("projects.updated"));
    } else {
      await projectService.createProject({ workspaceId: activeWorkspace.id, ...values });
      showToast(t("projects.created"));
    }
    await loadProjects();
  };

  // Confirms and deletes the selected project.
  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await projectService.deleteProject(deleteTarget.id);
      showToast(t("projects.deleted"));
      setDeleteTarget(null);
      await loadProjects();
    } catch (err) {
      showToast(t(getErrorMessageKey(err)), { type: "error" });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="page">
      <div className="page__header">
        <div>
          <h1 className="page__title">{t("projects.title")}</h1>
          <p className="page__subtitle">{t("projects.subtitle")}</p>
        </div>

        {canCreate && (
          <div className="page__actions">
            <Button variant="primary" onClick={() => setFormState({ open: true, project: null })}>
              <Icon name="plus" />
              <span>{t("projects.create")}</span>
            </Button>
          </div>
        )}
      </div>

      <section className="grid grid--kpi">
        <div className="card kpi">
          <span className="kpi__label">{t("projects.kpi.total")}</span>
          <span className="kpi__value">{fmt.number(kpi.total)}</span>
        </div>
        <div className="card kpi">
          <span className="kpi__label">{t("projects.kpi.active")}</span>
          <span className="kpi__value">{fmt.number(kpi.active)}</span>
        </div>
        <div className="card kpi">
          <span className="kpi__label">{t("projects.kpi.completed")}</span>
          <span className="kpi__value">{fmt.number(kpi.completed)}</span>
        </div>
        <div className="card kpi">
          <span className="kpi__label">{t("projects.kpi.avgProgress")}</span>
          <span className="kpi__value">{fmt.percent(kpi.avgProgress / 100)}</span>
        </div>
      </section>

      <section className="filter-bar">
        <div className="filter-bar__search">
          <span className="filter-bar__search-icon">
            <Icon name="search" />
          </span>
          <input
            type="text"
            className="input filter-bar__search-input"
            placeholder={t("projects.searchPlaceholder")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <select
          className="select filter-bar__control"
          aria-label={t("projects.statusLabel")}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="all">{t("projects.allStatuses")}</option>
          {PROJECT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {t(`projects.statuses.${s}`)}
            </option>
          ))}
        </select>

        {hasFilters && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setQuery("");
              setStatusFilter("all");
            }}
          >
            <Icon name="close" />
            <span>{t("projects.clearFilters")}</span>
          </Button>
        )}
      </section>

      {loading ? (
        <div className="card">
          <div className="empty-state">
            <span className="spinner" aria-hidden="true" />
            <span>{t("common.loading")}</span>
          </div>
        </div>
      ) : filteredProjects.length === 0 ? (
        <div className="card">
          <div className="empty-state">
            <p className="empty-state__title">
              {hasFilters ? t("projects.emptyFiltered") : t("projects.empty")}
            </p>
            {!hasFilters && canCreate && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => setFormState({ open: true, project: null })}
              >
                <Icon name="plus" />
                <span>{t("projects.create")}</span>
              </Button>
            )}
          </div>
        </div>
      ) : (
        <section className="entity-grid">
          {filteredProjects.map((proj) => {
            const totalTasks = Number(proj.totalTasks) || 0;
            const doneTasks = Number(proj.doneTasks) || 0;
            const progress = Number(proj.progress) || 0;
            const manageable = canManageProject(proj);

            return (
              <article key={proj.id} className="project-card">
                <div className="project-card__head">
                  <div>
                    <h2 className="project-card__title">{proj.name}</h2>
                    {proj.description && <p className="project-card__desc">{proj.description}</p>}
                  </div>
                  <div className="entity-card__actions">
                    {manageable && (
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          iconOnly
                          aria-label={t("projects.edit")}
                          onClick={() => setFormState({ open: true, project: proj })}
                        >
                          <Icon name="edit" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          iconOnly
                          aria-label={t("projects.delete")}
                          onClick={() => setDeleteTarget(proj)}
                        >
                          <Icon name="trash" />
                        </Button>
                      </>
                    )}
                  </div>
                </div>

                <div className="project-card__progress">
                  <div className="project-card__progress-row">
                    <span>
                      {totalTasks > 0
                        ? t("projects.tasksProgress", {
                            done: fmt.number(doneTasks),
                            total: fmt.number(totalTasks),
                          })
                        : t("projects.noLinkedTasks")}
                    </span>
                    <strong>{fmt.percent(progress / 100)}</strong>
                  </div>
                  <div className="progress">
                    <div className="progress__bar" style={{ width: `${progress}%` }} />
                  </div>
                </div>

                <div className="project-card__footer">
                  <div className="inline-stack">
                    <span className={`badge badge--${proj.status}`}>
                      {t(`projects.statuses.${proj.status}`)}
                    </span>
                    <span className="text-muted" style={{ fontSize: 12 }}>
                      {proj.dueDate ? fmt.dateKey(proj.dueDate) : t("projects.noDueDate")}
                    </span>
                  </div>

                  {canCreate && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setTaskModalProject(proj)}
                    >
                      <Icon name="plus" />
                      <span>{t("projects.addTaskToProject")}</span>
                    </Button>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}

      <ProjectFormModal
        open={formState.open}
        project={formState.project}
        onSubmit={handleSaveProject}
        onClose={() => setFormState({ open: false, project: null })}
      />

      <TaskFormModal
        open={Boolean(taskModalProject)}
        projectId={taskModalProject?.id ?? null}
        projects={projects}
        onSaved={loadProjects}
        onClose={() => setTaskModalProject(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={t("projects.deleteConfirmTitle")}
        message={
          deleteTarget
            ? t("projects.deleteConfirmMessage", { name: deleteTarget.name })
            : ""
        }
        confirmLabel={t("common.delete")}
        danger
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
