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
import { TASK_PRIORITIES, TASK_STATUSES } from "@/models/constants";
import { createSubtaskRecord } from "@/models/organization";
import { validateTaskValues } from "@/models/task";
import { PERMISSIONS } from "@/utils/permissions";
import { getErrorMessageKey } from "@/utils/errors";
import Avatar from "./Avatar";
import Button from "./Button";
import Icon from "./Icon";
import DateField from "./DateField";
import { SelectInput, TextArea, TextInput } from "./FormControls";
import { ConfirmDialog } from "./Modal";

function buildFormState(task, fallbackColumnId) {
  return {
    title: task?.title ?? "",
    description: task?.description ?? "",
    dueDate: task?.dueDate ?? "",
    dueTime: task?.dueTime ?? "",
    priority: task?.priority ?? "medium",
    columnId: task?.columnId ?? fallbackColumnId ?? "",
    assigneeId: task?.assigneeId ?? "",
  };
}

// Slide-over task inspector: editable metadata, mobile-friendly column mover, subtasks checklist, and comments.
export default function TaskDetailDrawer({ task, columns = [], members = [], onClose }) {
  const t = useTranslations();
  const { dir } = useAppLocale();
  const fmt = useFormatters();
  const { user } = useAuth();
  const { updateTask, deleteTask } = useTasks();
  const { can } = usePermissions();
  const { showToast } = useToast();

  const canEdit = can(PERMISSIONS.TASK_EDIT);
  const canAssign = can(PERMISSIONS.TASK_ASSIGN);
  const canComment = can(PERMISSIONS.TASK_COMMENT);
  const canDelete = task ? can(PERMISSIONS.TASK_DELETE, { isCreator: task.createdBy === user?.id }) : false;

  const fallbackColId = columns[0]?.id ?? "";
  const savedKey = JSON.stringify(buildFormState(task, fallbackColId));
  const savedState = useMemo(() => JSON.parse(savedKey), [savedKey]);

  const [form, setForm] = useState(savedState);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const [subtaskTitle, setSubtaskTitle] = useState("");
  const [subtaskBusy, setSubtaskBusy] = useState(false);

  const [comments, setComments] = useState([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentBody, setCommentBody] = useState("");
  const [commentBusy, setCommentBusy] = useState(false);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);

  useEffect(() => {
    setForm(savedState);
    setErrors({});
  }, [savedState]);

  const isDirty = Boolean(task) && JSON.stringify(form) !== savedKey;

  const requestClose = useCallback(() => {
    if (isDirty) {
      setDiscardOpen(true);
      return;
    }
    onClose();
  }, [isDirty, onClose]);

  useEffect(() => {
    if (!task) return undefined;
    const onKeyDown = (event) => {
      if (event.key !== "Escape") return;
      if (deleteOpen || discardOpen) return;
      requestClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [task, deleteOpen, discardOpen, requestClose]);

  useEffect(() => {
    if (!task?.id) {
      setComments([]);
      return undefined;
    }
    let cancelled = false;
    setCommentsLoading(true);
    organizationService
      .listTaskComments(task.id)
      .then((list) => {
        if (!cancelled) setComments(list);
      })
      .catch(() => {
        if (!cancelled) setComments([]);
      })
      .finally(() => {
        if (!cancelled) setCommentsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [task?.id]);

  if (!task) return null;

  const subtasks = Array.isArray(task.subtasks) ? task.subtasks : [];
  const completedSubtasks = subtasks.filter((s) => s.completed).length;
  const subtaskFraction = subtasks.length > 0 ? completedSubtasks / subtasks.length : 0;

  const setField = (key, val) => {
    setForm((prev) => ({
      ...prev,
      [key]: val,
      ...(key === "dueDate" && !val ? { dueTime: "" } : {}),
    }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const handleSaveDetails = async (event) => {
    event.preventDefault();
    if (!canEdit || saving) return;

    const targetCol = columns.find((c) => c.id === form.columnId);
    const syncedStatus =
      targetCol?.key && TASK_STATUSES.includes(targetCol.key) ? targetCol.key : task.status;

    const candidate = {
      title: form.title,
      description: form.description,
      dueDate: form.dueDate || null,
      dueTime: form.dueDate && form.dueTime ? form.dueTime : null,
      priority: form.priority,
      status: syncedStatus,
      columnId: form.columnId || fallbackColId,
      assigneeId: form.assigneeId || null,
    };

    const validation = validateTaskValues(candidate);
    if (Object.keys(validation).length > 0) {
      setErrors(validation);
      return;
    }

    setSaving(true);
    try {
      await updateTask(task.id, candidate);
      showToast(t("tasks.updated"));
    } catch (err) {
      showToast(t(getErrorMessageKey(err)), { type: "error" });
    } finally {
      setSaving(false);
    }
  };

  const handleAddSubtask = async (event) => {
    event.preventDefault();
    if (!canEdit || !subtaskTitle.trim() || subtaskBusy) return;
    setSubtaskBusy(true);
    try {
      const nextSubtasks = [...subtasks, createSubtaskRecord({ title: subtaskTitle })];
      await updateTask(task.id, { subtasks: nextSubtasks });
      setSubtaskTitle("");
      showToast(t("kanban.subtaskAdded"));
    } catch (err) {
      showToast(t(getErrorMessageKey(err)), { type: "error" });
    } finally {
      setSubtaskBusy(false);
    }
  };

  const handleToggleSubtask = async (subtaskId) => {
    if (!canEdit || subtaskBusy) return;
    setSubtaskBusy(true);
    try {
      const nextSubtasks = subtasks.map((s) =>
        s.id === subtaskId ? { ...s, completed: !s.completed } : s
      );
      await updateTask(task.id, { subtasks: nextSubtasks });
    } catch (err) {
      showToast(t(getErrorMessageKey(err)), { type: "error" });
    } finally {
      setSubtaskBusy(false);
    }
  };

  const handleDeleteSubtask = async (subtaskId) => {
    if (!canEdit || subtaskBusy) return;
    setSubtaskBusy(true);
    try {
      const nextSubtasks = subtasks.filter((s) => s.id !== subtaskId);
      await updateTask(task.id, { subtasks: nextSubtasks });
      showToast(t("kanban.subtaskDeleted"));
    } catch (err) {
      showToast(t(getErrorMessageKey(err)), { type: "error" });
    } finally {
      setSubtaskBusy(false);
    }
  };

  const handlePostComment = async (event) => {
    event.preventDefault();
    if (!canComment || !commentBody.trim() || commentBusy) return;
    setCommentBusy(true);
    try {
      const created = await organizationService.addTaskComment({
        taskId: task.id,
        body: commentBody,
      });
      setComments((prev) => [...prev, created]);
      setCommentBody("");
      showToast(t("kanban.commentPosted"));
    } catch (err) {
      showToast(t(getErrorMessageKey(err)), { type: "error" });
    } finally {
      setCommentBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    setDeleting(true);
    try {
      await deleteTask(task.id);
      showToast(t("tasks.deleted"));
      setDeleteOpen(false);
      onClose();
    } catch (err) {
      showToast(t(getErrorMessageKey(err)), { type: "error" });
      setDeleting(false);
    }
  };

  return (
    <>
      <div
        className="drawer-backdrop"
        dir={dir}
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) requestClose();
        }}
      >
        <aside className="drawer" role="dialog" aria-modal="true" aria-label={t("kanban.taskDetails")}>
          <div className="drawer__header">
            <h2 className="drawer__title truncate">{t("kanban.taskDetails")}</h2>
            <Button variant="ghost" size="sm" iconOnly aria-label={t("common.close")} onClick={requestClose}>
              <Icon name="close" />
            </Button>
          </div>

          <div className="drawer__body">
            {/* Core Task Details Form */}
            <form
              id="drawer-task-form"
              className="drawer__section drawer__section--first"
              onSubmit={handleSaveDetails}
            >
              <TextInput
                label={t("tasks.titleLabel")}
                value={form.title}
                disabled={!canEdit}
                onChange={(e) => setField("title", e.target.value)}
                error={errors.title ? t(errors.title) : ""}
              />

              <TextArea
                label={t("tasks.descriptionLabel")}
                optional
                value={form.description}
                disabled={!canEdit}
                onChange={(e) => setField("description", e.target.value)}
              />

              <div className="form-grid">
                <SelectInput
                  label={t("kanban.column")}
                  disabled={!canEdit}
                  value={form.columnId}
                  onChange={(e) => setField("columnId", e.target.value)}
                  options={columns.map((c) => ({ value: c.id, label: c.key && TASK_STATUSES.includes(c.key) ? t(`tasks.statuses.${c.key}`) : c.title }))}
                />

                <SelectInput
                  label={t("tasks.priority")}
                  disabled={!canEdit}
                  value={form.priority}
                  onChange={(e) => setField("priority", e.target.value)}
                  options={TASK_PRIORITIES.map((p) => ({
                    value: p,
                    label: t(`tasks.priorities.${p}`),
                  }))}
                />

                <SelectInput
                  className="form-grid__full"
                  label={t("kanban.assignee")}
                  optional
                  disabled={!canAssign}
                  value={form.assigneeId}
                  onChange={(e) => setField("assigneeId", e.target.value)}
                  options={[
                    { value: "", label: t("kanban.unassigned") },
                    ...members.map((m) => ({ value: m.userId, label: m.name })),
                  ]}
                />

                <DateField
                  className="form-grid__full"
                  label={t("tasks.dueDate")}
                  optional
                  value={form.dueDate}
                  onChange={(iso) => {
                    if (canEdit) setField("dueDate", iso);
                  }}
                  error={errors.dueDate ? t(errors.dueDate) : ""}
                />

                <TextInput
                  type="time"
                  dir="ltr"
                  label={t("tasks.dueTime")}
                  optional
                  disabled={!canEdit || !form.dueDate}
                  value={form.dueTime}
                  onChange={(e) => setField("dueTime", e.target.value)}
                  error={errors.dueTime ? t(errors.dueTime) : ""}
                />
              </div>

              {canEdit && isDirty && (
                <div className="inline-stack" style={{ justifyContent: "flex-end" }}>
                  <Button variant="secondary" size="sm" onClick={() => setForm(savedState)} disabled={saving}>
                    {t("common.cancel")}
                  </Button>
                  <Button variant="primary" size="sm" type="submit" loading={saving}>
                    {t("common.save")}
                  </Button>
                </div>
              )}
            </form>

            {/* Subtasks Checklist */}
            <section className="drawer__section">
              <div className="drawer__section-head">
                <h3 className="drawer__section-title">{t("kanban.subtasks")}</h3>
                {subtasks.length > 0 && (
                  <span className="badge">
                    {t("kanban.subtaskProgress", {
                      done: fmt.number(completedSubtasks),
                      total: fmt.number(subtasks.length),
                    })}
                  </span>
                )}
              </div>

              {subtasks.length > 0 && (
                <div className="progress">
                  <div className="progress__bar" style={{ width: `${Math.round(subtaskFraction * 100)}%` }} />
                </div>
              )}

              {subtasks.length === 0 ? (
                <p className="text-muted" style={{ fontSize: 13 }}>
                  {t("kanban.noSubtasks")}
                </p>
              ) : (
                <div className="subtask-list">
                  {subtasks.map((sub) => (
                    <div key={sub.id} className="subtask-item">
                      <label className="subtask-item__check">
                        <input
                          type="checkbox"
                          checked={Boolean(sub.completed)}
                          disabled={!canEdit || subtaskBusy}
                          onChange={() => handleToggleSubtask(sub.id)}
                        />
                        <span
                          className={`subtask-item__title truncate ${sub.completed ? "subtask-item__title--done" : ""}`}
                        >
                          {sub.title}
                        </span>
                      </label>
                      {canEdit && (
                        <Button
                          variant="ghost"
                          size="sm"
                          iconOnly
                          disabled={subtaskBusy}
                          aria-label={t("common.delete")}
                          onClick={() => handleDeleteSubtask(sub.id)}
                        >
                          <Icon name="close" />
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {canEdit && (
                <form className="subtask-form" onSubmit={handleAddSubtask}>
                  <input
                    type="text"
                    className="input"
                    placeholder={t("kanban.subtaskPlaceholder")}
                    value={subtaskTitle}
                    onChange={(e) => setSubtaskTitle(e.target.value)}
                  />
                  <Button
                    variant="secondary"
                    type="submit"
                    loading={subtaskBusy}
                    disabled={!subtaskTitle.trim()}
                  >
                    <Icon name="plus" />
                    <span>{t("common.add")}</span>
                  </Button>
                </form>
              )}
            </section>

            {/* Comments Thread */}
            <section className="drawer__section">
              <div className="drawer__section-head">
                <h3 className="drawer__section-title">{t("kanban.comments")}</h3>
                <span className="badge">{fmt.number(comments.length)}</span>
              </div>

              {commentsLoading ? (
                <p className="text-muted" style={{ fontSize: 13 }}>
                  {t("common.loading")}
                </p>
              ) : comments.length === 0 ? (
                <p className="text-muted" style={{ fontSize: 13 }}>
                  {t("kanban.noComments")}
                </p>
              ) : (
                <div className="comment-list">
                  {comments.map((cmt) => (
                    <div key={cmt.id} className="comment-item">
                      <Avatar user={{ displayName: cmt.authorName, avatarUrl: cmt.authorAvatar }} size="sm" />
                      <div className="comment-item__content">
                        <div className="comment-item__head">
                          <span className="comment-item__author">{cmt.authorName}</span>
                          <span className="comment-item__time">{fmt.relative(cmt.createdAt)}</span>
                        </div>
                        <p className="comment-item__body">{cmt.body}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {canComment && (
                <form className="comment-form" onSubmit={handlePostComment}>
                  <textarea
                    className="textarea"
                    rows={2}
                    placeholder={t("kanban.commentPlaceholder")}
                    value={commentBody}
                    onChange={(e) => setCommentBody(e.target.value)}
                  />
                  <div className="comment-form__actions">
                    <Button
                      variant="primary"
                      size="sm"
                      type="submit"
                      loading={commentBusy}
                      disabled={!commentBody.trim()}
                    >
                      <Icon name="send" />
                      <span>{t("kanban.postComment")}</span>
                    </Button>
                  </div>
                </form>
              )}
            </section>
          </div>

          <div className="drawer__footer">
            {canDelete ? (
              <Button variant="danger" size="sm" onClick={() => setDeleteOpen(true)}>
                <Icon name="trash" />
                <span>{t("tasks.delete")}</span>
              </Button>
            ) : (
              <span />
            )}

            <Button variant="secondary" size="sm" onClick={requestClose}>
              {t("common.close")}
            </Button>
          </div>
        </aside>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        title={t("tasks.deleteConfirmTitle")}
        message={t("tasks.deleteConfirmMessage", { title: task.title })}
        confirmLabel={t("common.delete")}
        danger
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteOpen(false)}
      />

      <ConfirmDialog
        open={discardOpen}
        title={t("common.unsavedChangesTitle")}
        message={t("common.unsavedChangesMessage")}
        confirmLabel={t("common.discard")}
        danger
        onConfirm={() => {
          setDiscardOpen(false);
          onClose();
        }}
        onCancel={() => setDiscardOpen(false)}
      />
    </>
  );
}
