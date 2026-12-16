"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useAuth } from "@/context/AuthContext";
import { usePermissions, useWorkspace } from "@/context/WorkspaceContext";
import { useTasks } from "@/context/TaskContext";
import { usePreferences } from "@/context/PreferencesContext";
import { useFormatters } from "@/i18n/useFormatters";
import { useToast } from "@/context/ToastContext";
import { WORKSPACE_TYPES } from "@/models/constants";
import { PERMISSIONS } from "@/utils/permissions";
import { getDisplayName } from "@/utils/profile";
import { getTodayIso } from "@/utils/calendar";
import { getErrorMessageKey } from "@/utils/errors";
import Button from "@/components/Button";
import Icon from "@/components/Icon";
import TaskFormModal from "@/components/TaskFormModal";
import { ConfirmDialog } from "@/components/Modal";

// Main Dashboard: clean empty state first, real KPIs, and inline Edit/Delete actions on task rows.
export default function DashboardPage() {
  const t = useTranslations();
  const { user } = useAuth();
  const { activeWorkspace, organizations, openCreateOrganization, openJoinOrganization } = useWorkspace();
  const { can } = usePermissions();
  const { tasks, updateTask, deleteTask } = useTasks();
  const { timeZone } = usePreferences();
  const fmt = useFormatters();
  const { showToast } = useToast();

  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const canCreate = can(PERMISSIONS.TASK_CREATE);
  const canEdit = can(PERMISSIONS.TASK_EDIT);
  const canDeleteTask = (task) => can(PERMISSIONS.TASK_DELETE, { isCreator: task.createdBy === user?.id });

  const displayName = getDisplayName(user);
  const workspaceLabel =
    activeWorkspace.type === WORKSPACE_TYPES.PERSONAL
      ? t("workspace.personal")
      : activeWorkspace.name;

  const todayIso = useMemo(() => getTodayIso(timeZone), [timeZone]);

  const stats = useMemo(() => {
    const total = tasks.length;
    const todo = tasks.filter((item) => item.status === "todo").length;
    const inProgress = tasks.filter((item) => item.status === "inProgress").length;
    const done = tasks.filter((item) => item.status === "done").length;
    const overdue = tasks.filter(
      (item) => item.status !== "done" && item.dueDate && item.dueDate < todayIso
    ).length;
    return { total, todo, inProgress, done, overdue };
  }, [tasks, todayIso]);

  const upcomingTasks = useMemo(
    () => tasks.filter((item) => item.status !== "done").slice(0, 6),
    [tasks]
  );

  const isEmpty = tasks.length === 0 && organizations.length === 0;

  const toggleDone = async (task) => {
    const nextStatus = task.status === "done" ? "todo" : "done";
    await updateTask(task.id, { status: nextStatus });
    showToast(t("tasks.updated"));
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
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

  return (
    <div className="page">
      <div className="page__header">
        <div>
          <h1 className="page__title">
            {displayName ? t("dashboard.greeting", { name: displayName }) : t("dashboard.welcomeTitle")}
          </h1>
          <p className="page__subtitle">
            {t("dashboard.workspaceSummary", { name: workspaceLabel })}
          </p>
        </div>

        <div className="page__actions">
          <Button variant="secondary" onClick={openCreateOrganization}>
            <Icon name="building" />
            <span>{t("dashboard.createOrganization")}</span>
          </Button>
          {canCreate && (
            <Button
              variant="primary"
              onClick={() => {
                setEditingTask(null);
                setTaskModalOpen(true);
              }}
            >
              <Icon name="plus" />
              <span>{tasks.length === 0 ? t("dashboard.addFirstTask") : t("dashboard.addTask")}</span>
            </Button>
          )}
        </div>
      </div>

      {isEmpty || tasks.length === 0 ? (
        <section className="hero">
          <h2 className="hero__title">{t("dashboard.welcomeTitle")}</h2>
          <p className="hero__text">{t("dashboard.welcomeText")}</p>
          <div className="hero__actions">
            {canCreate && (
              <Button
                variant="primary"
                onClick={() => {
                  setEditingTask(null);
                  setTaskModalOpen(true);
                }}
              >
                <Icon name="plus" />
                <span>{t("dashboard.addFirstTask")}</span>
              </Button>
            )}
            <Button variant="secondary" onClick={openCreateOrganization}>
              <Icon name="building" />
              <span>{t("dashboard.createOrganization")}</span>
            </Button>
            <Button variant="ghost" onClick={openJoinOrganization}>
              <Icon name="users" />
              <span>{t("dashboard.joinOrganization")}</span>
            </Button>
          </div>
        </section>
      ) : (
        <>
          <section className="grid grid--kpi">
            <div className="card kpi">
              <span className="kpi__label">{t("dashboard.kpi.total")}</span>
              <span className="kpi__value">{fmt.number(stats.total)}</span>
            </div>
            <div className="card kpi">
              <span className="kpi__label">{t("dashboard.kpi.todo")}</span>
              <span className="kpi__value">{fmt.number(stats.todo)}</span>
            </div>
            <div className="card kpi">
              <span className="kpi__label">{t("dashboard.kpi.inProgress")}</span>
              <span className="kpi__value">{fmt.number(stats.inProgress)}</span>
            </div>
            <div className="card kpi">
              <span className="kpi__label">{t("dashboard.kpi.done")}</span>
              <span className="kpi__value">{fmt.number(stats.done)}</span>
            </div>
            <div className="card kpi">
              <span className="kpi__label">{t("dashboard.kpi.overdue")}</span>
              <span className="kpi__value">{fmt.number(stats.overdue)}</span>
            </div>
          </section>

          <section className="card">
            <div className="card__header">
              <h2 className="card__title">{t("dashboard.upcomingTitle")}</h2>
              <Link href="/calendar" className="btn btn--ghost btn--sm">
                <span>{t("dashboard.viewCalendar")}</span>
                <Icon name="chevronRight" />
              </Link>
            </div>

            {upcomingTasks.length === 0 ? (
              <div className="empty-state">
                <p>{t("dashboard.upcomingEmpty")}</p>
              </div>
            ) : (
              <div className="task-list">
                {upcomingTasks.map((task) => (
                  <div key={task.id} className="task-row">
                    <div className="task-row__main">
                      <Button
                        variant="ghost"
                        size="sm"
                        iconOnly
                        aria-label={task.status === "done" ? t("tasks.markTodo") : t("tasks.markDone")}
                        onClick={() => toggleDone(task)}
                      >
                        <Icon name="checkMark" />
                      </Button>
                      <button
                        type="button"
                        className={`task-row__title truncate ${task.status === "done" ? "task-row__title--done" : ""}`}
                        onClick={() => {
                          if (!canEdit) return;
                          setEditingTask(task);
                          setTaskModalOpen(true);
                        }}
                      >
                        {task.title}
                      </button>
                    </div>
                    <div className="task-row__meta">
                      <span className={`badge badge--${task.priority}`}>
                        {t(`tasks.priorities.${task.priority}`)}
                      </span>
                      {task.dueDate && (
                        <span className="text-muted" style={{ fontSize: "12px" }}>
                          {fmt.dateKey(task.dueDate)}
                        </span>
                      )}
                      {canEdit && (
                        <Button
                          variant="ghost"
                          size="sm"
                          iconOnly
                          aria-label={t("tasks.edit")}
                          onClick={() => {
                            setEditingTask(task);
                            setTaskModalOpen(true);
                          }}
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
                ))}
              </div>
            )}
          </section>
        </>
      )}

      <TaskFormModal
        open={taskModalOpen}
        task={editingTask}
        onClose={() => {
          setTaskModalOpen(false);
          setEditingTask(null);
        }}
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
