"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { useAppLocale } from "@/i18n/I18nProvider";
import { useFormatters } from "@/i18n/useFormatters";
import { useAuth } from "@/context/AuthContext";
import { useTasks } from "@/context/TaskContext";
import { usePermissions } from "@/context/WorkspaceContext";
import { useToast } from "@/context/ToastContext";
import * as organizationService from "@/services/organizationService";
import { TASK_STATUSES } from "@/models/constants";
import { PERMISSIONS } from "@/utils/permissions";
import { getErrorMessageKey } from "@/utils/errors";
import Avatar from "./Avatar";
import Button from "./Button";
import Icon from "./Icon";
import Modal, { ConfirmDialog } from "./Modal";
import { TextInput } from "./FormControls";
import TaskFormModal from "./TaskFormModal";
import TaskDetailDrawer from "./TaskDetailDrawer";

// Resolves which column owns a task, tolerating legacy or deleted column IDs gracefully.
function resolveTaskColumnId(task, columns) {
  if (columns.length === 0) return "";
  if (task.columnId && columns.some((c) => c.id === task.columnId)) return task.columnId;
  const byKey = columns.find((c) => c.key && c.key === task.status);
  return byKey ? byKey.id : columns[0].id;
}

// Interactive team Kanban board with HTML5 Drag & Drop, column CRUD, RBAC guards, and TaskDetailDrawer.
export default function KanbanBoard({ team, departmentId, members = [] }) {
  const t = useTranslations();
  const { locale } = useAppLocale();
  const fmt = useFormatters();
  const { user } = useAuth();
  const { tasks, updateTask, deleteTask, reload: reloadTasks } = useTasks();
  const { can } = usePermissions();
  const { showToast } = useToast();

  const [columns, setColumns] = useState([]);
  const [loadingCols, setLoadingCols] = useState(true);

  const [draggingId, setDraggingId] = useState(null);
  const [dragOverColId, setDragOverColId] = useState(null);

  const [selectedTaskId, setSelectedTaskId] = useState(null);
  const [createTaskCol, setCreateTaskCol] = useState(null);

  const [colModalOpen, setColModalOpen] = useState(false);
  const [newColTitle, setNewColTitle] = useState("");
  const [colError, setColError] = useState("");
  const [colBusy, setColBusy] = useState(false);

  const [deleteColTarget, setDeleteColTarget] = useState(null);
  const [deleteTaskTarget, setDeleteTaskTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const canManageCols = can(PERMISSIONS.WORKFLOW_COLUMNS_MANAGE);
  const canCreateTask = can(PERMISSIONS.TASK_CREATE);
  const canEditTask = can(PERMISSIONS.TASK_EDIT);
  const canDeleteTask = (task) => can(PERMISSIONS.TASK_DELETE, { isCreator: task.createdBy === user?.id });

  const loadColumns = useCallback(async () => {
    setLoadingCols(true);
    try {
      const cols = await organizationService.listBoardColumns(team.id, locale);
      setColumns(cols);
    } catch (err) {
      showToast(t(getErrorMessageKey(err)), { type: "error" });
    } finally {
      setLoadingCols(false);
    }
  }, [team.id, locale, showToast, t]);

  useEffect(() => {
    loadColumns();
  }, [loadColumns]);

  const teamTasks = useMemo(
    () => tasks.filter((item) => item.teamId === team.id),
    [tasks, team.id]
  );

  const tasksByColumn = useMemo(() => {
    const map = Object.fromEntries(columns.map((col) => [col.id, []]));
    teamTasks.forEach((task) => {
      const targetId = resolveTaskColumnId(task, columns);
      if (targetId && map[targetId]) {
        map[targetId].push(task);
      }
    });
    return map;
  }, [teamTasks, columns]);

  const membersById = useMemo(
    () => Object.fromEntries(members.map((m) => [m.userId, m])),
    [members]
  );

  const selectedTask = useMemo(
    () => teamTasks.find((item) => item.id === selectedTaskId) ?? null,
    [teamTasks, selectedTaskId]
  );

  const handleDragStart = (event, task) => {
    if (!canEditTask) return;
    setDraggingId(task.id);
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", task.id);
  };

  const handleDragOver = (event, colId) => {
    if (!canEditTask) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    if (dragOverColId !== colId) setDragOverColId(colId);
  };

  const handleDrop = async (event, targetCol) => {
    event.preventDefault();
    const taskId = event.dataTransfer.getData("text/plain") || draggingId;
    setDraggingId(null);
    setDragOverColId(null);

    if (!taskId || !canEditTask) return;
    const task = teamTasks.find((item) => item.id === taskId);
    if (!task) return;

    const currentColId = resolveTaskColumnId(task, columns);
    if (currentColId === targetCol.id) return;

    const syncedStatus =
      targetCol.key && TASK_STATUSES.includes(targetCol.key) ? targetCol.key : task.status;

    try {
      await updateTask(task.id, { columnId: targetCol.id, status: syncedStatus });
      showToast(t("kanban.taskMoved"));
    } catch (err) {
      showToast(t(getErrorMessageKey(err)), { type: "error" });
    }
  };

  const handleCreateColumn = async (event) => {
    event.preventDefault();
    if (!newColTitle.trim()) {
      setColError(t("validation.required"));
      return;
    }
    setColBusy(true);
    setColError("");
    try {
      await organizationService.createBoardColumn({ teamId: team.id, title: newColTitle });
      showToast(t("kanban.columnCreated"));
      setNewColTitle("");
      setColModalOpen(false);
      await loadColumns();
    } catch (err) {
      setColError(t(getErrorMessageKey(err)));
    } finally {
      setColBusy(false);
    }
  };

  const handleConfirmDeleteColumn = async () => {
    if (!deleteColTarget) return;
    setDeleting(true);
    try {
      await organizationService.deleteBoardColumn(deleteColTarget.id);
      showToast(t("kanban.columnDeleted"));
      setDeleteColTarget(null);
      await Promise.all([loadColumns(), reloadTasks()]);
    } catch (err) {
      showToast(t(getErrorMessageKey(err)), { type: "error" });
    } finally {
      setDeleting(false);
    }
  };

  const handleConfirmDeleteTask = async () => {
    if (!deleteTaskTarget) return;
    setDeleting(true);
    try {
      await deleteTask(deleteTaskTarget.id);
      showToast(t("tasks.deleted"));
      setDeleteTaskTarget(null);
    } catch (err) {
      showToast(t(getErrorMessageKey(err)), { type: "error" });
    } finally {
      setDeleting(false);
    }
  };

  if (loadingCols) {
    return (
      <div className="empty-state">
        <span className="spinner" aria-hidden="true" />
        <span>{t("common.loading")}</span>
      </div>
    );
  }

  return (
    <>
      <div className="kanban-toolbar">
        <span className="kanban-toolbar__hint">{t("kanban.dragHint")}</span>
        <div className="inline-stack">
          {canManageCols && (
            <Button variant="secondary" size="sm" onClick={() => setColModalOpen(true)}>
              <Icon name="plus" />
              <span>{t("kanban.addColumn")}</span>
            </Button>
          )}
          {canCreateTask && columns[0] && (
            <Button variant="primary" size="sm" onClick={() => setCreateTaskCol(columns[0])}>
              <Icon name="plus" />
              <span>{t("tasks.add")}</span>
            </Button>
          )}
        </div>
      </div>

      <div className="kanban-board">
        {columns.map((col) => {
          const colTasks = tasksByColumn[col.id] ?? [];
          const isOver = dragOverColId === col.id;

          return (
            <section
              key={col.id}
              className={`kanban-column ${isOver ? "kanban-column--drag-over" : ""}`}
              onDragOver={(e) => handleDragOver(e, col.id)}
              onDragLeave={() => {
                if (dragOverColId === col.id) setDragOverColId(null);
              }}
              onDrop={(e) => handleDrop(e, col)}
            >
              <header className="kanban-column__header">
                <div className="kanban-column__title-group">
                  <h2 className="kanban-column__title truncate">{col.key && TASK_STATUSES.includes(col.key) ? t(`tasks.statuses.${col.key}`) : col.title}</h2>
                  <span className="badge">{fmt.number(colTasks.length)}</span>
                </div>

                <div className="kanban-column__actions">
                  {canCreateTask && (
                    <Button
                      variant="ghost"
                      size="sm"
                      iconOnly
                      aria-label={t("kanban.addTaskInColumn")}
                      title={t("kanban.addTaskInColumn")}
                      onClick={() => setCreateTaskCol(col)}
                    >
                      <Icon name="plus" />
                    </Button>
                  )}
                  {canManageCols && columns.length > 1 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      iconOnly
                      aria-label={t("kanban.deleteColumnTitle")}
                      onClick={() => setDeleteColTarget(col)}
                    >
                      <Icon name="trash" />
                    </Button>
                  )}
                </div>
              </header>

              <div className="kanban-column__body">
                {colTasks.length === 0 ? (
                  <div className="kanban-column__empty">{t("kanban.emptyColumn")}</div>
                ) : (
                  colTasks.map((task) => {
                    const subtasks = Array.isArray(task.subtasks) ? task.subtasks : [];
                    const doneSubtasks = subtasks.filter((s) => s.completed).length;
                    const assignee = task.assigneeId ? membersById[task.assigneeId] : null;
                    const isDone = task.status === "done" || col.key === "done";

                    return (
                      <article
                        key={task.id}
                        className={`kanban-card ${draggingId === task.id ? "kanban-card--dragging" : ""}`}
                        draggable={canEditTask}
                        onDragStart={(e) => handleDragStart(e, task)}
                        onDragEnd={() => {
                          setDraggingId(null);
                          setDragOverColId(null);
                        }}
                        onClick={() => setSelectedTaskId(task.id)}
                      >
                        <div className="kanban-card__top">
                          <h3 className={`kanban-card__title ${isDone ? "kanban-card__title--done" : ""}`}>
                            {task.title}
                          </h3>
                          {canDeleteTask(task) && (
                            <Button
                              variant="ghost"
                              size="sm"
                              iconOnly
                              aria-label={t("tasks.delete")}
                              onClick={(e) => {
                                e.stopPropagation();
                                setDeleteTaskTarget(task);
                              }}
                            >
                              <Icon name="trash" />
                            </Button>
                          )}
                        </div>

                        {task.description && <p className="kanban-card__desc">{task.description}</p>}

                        <div className="kanban-card__footer">
                          <div className="kanban-card__meta">
                            <span className={`badge badge--${task.priority}`}>
                              {t(`tasks.priorities.${task.priority}`)}
                            </span>
                            {task.dueDate && (
                              <span className="kanban-card__date">{fmt.dateKey(task.dueDate)}</span>
                            )}
                            {subtasks.length > 0 && (
                              <span className="kanban-card__subtasks">
                                <Icon name="check" />
                                <span>
                                  {fmt.number(doneSubtasks)}/{fmt.number(subtasks.length)}
                                </span>
                              </span>
                            )}
                          </div>

                          {assignee && (
                            <Avatar
                              user={{ displayName: assignee.name, avatarUrl: assignee.avatarUrl }}
                              size="sm"
                              alt={assignee.name}
                            />
                          )}
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            </section>
          );
        })}
      </div>

      {/* Add Task in Selected Column */}
      <TaskFormModal
        open={Boolean(createTaskCol)}
        departmentId={departmentId}
        teamId={team.id}
        columnId={createTaskCol?.id ?? null}
        defaultStatus={
          createTaskCol?.key && TASK_STATUSES.includes(createTaskCol.key) ? createTaskCol.key : "todo"
        }
        members={members}
        onClose={() => setCreateTaskCol(null)}
      />

      {/* Slide-Over Task Detail Drawer */}
      <TaskDetailDrawer
        task={selectedTask}
        columns={columns}
        members={members}
        onClose={() => setSelectedTaskId(null)}
      />

      {/* Add Column Modal */}
      <Modal
        open={colModalOpen}
        title={t("kanban.addColumn")}
        onClose={() => {
          setColModalOpen(false);
          setNewColTitle("");
          setColError("");
        }}
        isDirty={Boolean(newColTitle.trim())}
        footer={
          <>
            <Button variant="secondary" onClick={() => setColModalOpen(false)} disabled={colBusy}>
              {t("common.cancel")}
            </Button>
            <Button variant="primary" type="submit" form="add-column-form" loading={colBusy}>
              {t("common.add")}
            </Button>
          </>
        }
      >
        <form id="add-column-form" className="vertical-stack" onSubmit={handleCreateColumn}>
          <TextInput
            label={t("kanban.columnTitle")}
            placeholder={t("kanban.columnPlaceholder")}
            value={newColTitle}
            onChange={(e) => {
              setNewColTitle(e.target.value);
              if (colError) setColError("");
            }}
            error={colError}
            autoFocus
          />
        </form>
      </Modal>

      {/* Delete Column Confirm */}
      <ConfirmDialog
        open={Boolean(deleteColTarget)}
        title={t("kanban.deleteColumnTitle")}
        message={
          deleteColTarget ? t("kanban.deleteColumnConfirm", { title: deleteColTarget.title }) : ""
        }
        confirmLabel={t("common.delete")}
        danger
        loading={deleting}
        onConfirm={handleConfirmDeleteColumn}
        onCancel={() => setDeleteColTarget(null)}
      />

      {/* Quick Delete Task Confirm */}
      <ConfirmDialog
        open={Boolean(deleteTaskTarget)}
        title={t("tasks.deleteConfirmTitle")}
        message={
          deleteTaskTarget ? t("tasks.deleteConfirmMessage", { title: deleteTaskTarget.title }) : ""
        }
        confirmLabel={t("common.delete")}
        danger
        loading={deleting}
        onConfirm={handleConfirmDeleteTask}
        onCancel={() => setDeleteTaskTarget(null)}
      />
    </>
  );
}
