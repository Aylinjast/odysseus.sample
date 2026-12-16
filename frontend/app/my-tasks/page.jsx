"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { useAuth } from "@/context/AuthContext";
import { useTasks } from "@/context/TaskContext";
import { usePermissions, useWorkspace } from "@/context/WorkspaceContext";
import { useToast } from "@/context/ToastContext";
import { useFormatters } from "@/i18n/useFormatters";
import { TASK_PRIORITIES, TASK_STATUSES, WORKSPACE_TYPES } from "@/models/constants";
import { PERMISSIONS } from "@/utils/permissions";
import { getErrorMessageKey } from "@/utils/errors";
import Button from "@/components/Button";
import Icon from "@/components/Icon";
import TaskFormModal from "@/components/TaskFormModal";
import { ConfirmDialog } from "@/components/Modal";

// Full My Tasks view: workspace-scoped task list with search, status/priority filters, and full CRUD.
export default function MyTasksPage() {
  const t = useTranslations();
  const { user } = useAuth();
  const { activeWorkspace } = useWorkspace();
  const { can } = usePermissions();
  const { tasks, status, updateTask, deleteTask } = useTasks();
  const { showToast } = useToast();
  const fmt = useFormatters();

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [onlyMine, setOnlyMine] = useState(false);

  const [modalState, setModalState] = useState({ open: false, task: null });
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const isOrg = activeWorkspace.type === WORKSPACE_TYPES.ORGANIZATION;
  const workspaceLabel = isOrg ? activeWorkspace.name : t("workspace.personal");

  const canCreate = can(PERMISSIONS.TASK_CREATE);
  const canEdit = can(PERMISSIONS.TASK_EDIT);
  const canDeleteTask = (task) => can(PERMISSIONS.TASK_DELETE, { isCreator: task.createdBy === user?.id });

  const hasFilters = Boolean(query.trim() || statusFilter !== "all" || priorityFilter !== "all" || onlyMine);

  const filteredTasks = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return tasks.filter((task) => {
      if (statusFilter !== "all" && task.status !== statusFilter) return false;
      if (priorityFilter !== "all" && task.priority !== priorityFilter) return false;
      if (onlyMine && user?.id && task.assigneeId !== user.id && task.createdBy !== user.id) {
        return false;
      }
      if (!needle) return true;
      return (
        task.title.toLowerCase().includes(needle) ||
        (task.description || "").toLowerCase().includes(needle)
      );
    });
  }, [tasks, query, statusFilter, priorityFilter, onlyMine, user?.id]);

  // Toggles a task between done and todo with per-row duplicate-click protection.
  const handleToggleDone = async (task) => {
    if (!canEdit || busyId === task.id) return;
    setBusyId(task.id);
    try {
      const nextStatus = task.status === "done" ? "todo" : "done";
      await updateTask(task.id, { status: nextStatus });
      showToast(t("tasks.updated"));
    } catch (err) {
      showToast(t(getErrorMessageKey(err)), { type: "error" });
    } finally {
      setBusyId(null);
    }
  };

  // Deletes the confirmed task from the active workspace.
  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await deleteTask(deleteTarget.id);
      showToast(t("tasks.deleted"));
      setDeleteTarget(null);
    } catch (err) {
      showToast(t(getErrorMessageKey(err)), { type: "error" });
    } finally {
      setDeleting(false);
    }
  };

  // Resets all active search and filter controls.
  const clearFilters = () => {
    setQuery("");
    setStatusFilter("all");
    setPriorityFilter("all");
    setOnlyMine(false);
  };

  return (
    <div className="page">
      <div className="page__header">
        <div>
          <h1 className="page__title">{t("tasks.title")}</h1>
          <p className="page__subtitle">
            {t("dashboard.workspaceSummary", { name: workspaceLabel })} —{" "}
            {t("tasks.countSummary", { count: fmt.number(filteredTasks.length) })}
          </p>
        </div>

        {canCreate && (
          <div className="page__actions">
            <Button variant="primary" onClick={() => setModalState({ open: true, task: null })}>
              <Icon name="plus" />
              <span>{t("tasks.add")}</span>
            </Button>
          </div>
        )}
      </div>

      <section className="filter-bar" aria-label={t("common.search")}>
        <div className="filter-bar__search">
          <span className="filter-bar__search-icon">
            <Icon name="search" />
          </span>
          <input
            type="text"
            className="input filter-bar__search-input"
            placeholder={t("tasks.searchPlaceholder")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <select
          className="select filter-bar__control"
          aria-label={t("tasks.filterStatus")}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="all">{`${t("tasks.filterStatus")}: ${t("tasks.filterAll")}`}</option>
          {TASK_STATUSES.map((s) => (
            <option key={s} value={s}>
              {t(`tasks.statuses.${s}`)}
            </option>
          ))}
        </select>

        <select
          className="select filter-bar__control"
          aria-label={t("tasks.filterPriority")}
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
        >
          <option value="all">{`${t("tasks.filterPriority")}: ${t("tasks.filterAll")}`}</option>
          {TASK_PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {t(`tasks.priorities.${p}`)}
            </option>
          ))}
        </select>

        {isOrg && (
          <label className="filter-bar__toggle">
            <input
              type="checkbox"
              checked={onlyMine}
              onChange={(e) => setOnlyMine(e.target.checked)}
            />
            <span>{t("tasks.onlyAssignedToMe")}</span>
          </label>
        )}

        {hasFilters && (
          <Button variant="ghost" size="sm" onClick={clearFilters}>
            <Icon name="close" />
            <span>{t("tasks.clearFilters")}</span>
          </Button>
        )}
      </section>

      <section className="card">
        {status === "loading" ? (
          <div className="empty-state">
            <span className="spinner" aria-hidden="true" />
            <span>{t("common.loading")}</span>
          </div>
        ) : filteredTasks.length === 0 ? (
          <div className="empty-state">
            <p className="empty-state__title">
              {hasFilters ? t("tasks.emptyFiltered") : t("tasks.emptyList")}
            </p>
            {hasFilters ? (
              <Button variant="secondary" size="sm" onClick={clearFilters}>
                {t("tasks.clearFilters")}
              </Button>
            ) : (
              canCreate && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setModalState({ open: true, task: null })}
                >
                  <Icon name="plus" />
                  <span>{t("tasks.add")}</span>
                </Button>
              )
            )}
          </div>
        ) : (
          <div className="task-list">
            {filteredTasks.map((task) => {
              const subtasks = Array.isArray(task.subtasks) ? task.subtasks : [];
              const doneSubs = subtasks.filter((s) => s.completed).length;

              return (
                <div key={task.id} className="task-row">
                  <div className="task-row__main">
                    <Button
                      variant={task.status === "done" ? "primary" : "ghost"}
                      size="sm"
                      iconOnly
                      disabled={!canEdit}
                      loading={busyId === task.id}
                      aria-label={task.status === "done" ? t("tasks.markTodo") : t("tasks.markDone")}
                      onClick={() => handleToggleDone(task)}
                    >
                      <Icon name="checkMark" />
                    </Button>

                    <div className="task-row__body">
                      <button
                        type="button"
                        className={`task-row__title truncate ${task.status === "done" ? "task-row__title--done" : ""}`}
                        style={{ textAlign: "start" }}
                        onClick={() => {
                          if (!canEdit) return;
                          setModalState({ open: true, task });
                        }}
                      >
                        {task.title}
                      </button>
                      {task.description && (
                        <span className="task-row__desc truncate">{task.description}</span>
                      )}
                    </div>
                  </div>

                  <div className="task-row__meta">
                    <span className="badge">{t(`tasks.statuses.${task.status}`)}</span>
                    <span className={`badge badge--${task.priority}`}>
                      {t(`tasks.priorities.${task.priority}`)}
                    </span>
                    {subtasks.length > 0 && (
                      <span className="kanban-card__subtasks">
                        <Icon name="check" />
                        <span>
                          {fmt.number(doneSubs)}/{fmt.number(subtasks.length)}
                        </span>
                      </span>
                    )}
                    {task.dueDate && (
                      <span className="kanban-card__date">{fmt.dateKey(task.dueDate)}</span>
                    )}
                    {canEdit && (
                      <Button
                        variant="ghost"
                        size="sm"
                        iconOnly
                        aria-label={t("tasks.edit")}
                        onClick={() => setModalState({ open: true, task })}
                      >
                        <Icon name="edit" />
                      </Button>
                    )}
                    {canDeleteTask(task) && (
                      <Button
                        variant="ghost"
                        size="sm"
                        iconOnly
                        aria-label={t("tasks.delete")}
                        onClick={() => setDeleteTarget(task)}
                      >
                        <Icon name="trash" />
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <TaskFormModal
        open={modalState.open}
        task={modalState.task}
        onClose={() => setModalState({ open: false, task: null })}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={t("tasks.deleteConfirmTitle")}
        message={deleteTarget ? t("tasks.deleteConfirmMessage", { title: deleteTarget.title }) : ""}
        confirmLabel={t("common.delete")}
        danger
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
