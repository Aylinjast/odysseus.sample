"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { TASK_PRIORITIES, TASK_STATUSES } from "@/models/constants";
import { validateTaskValues } from "@/models/task";
import { useTasks } from "@/context/TaskContext";
import { usePermissions } from "@/context/WorkspaceContext";
import { useToast } from "@/context/ToastContext";
import { PERMISSIONS } from "@/utils/permissions";
import { getErrorMessageKey } from "@/utils/errors";
import Modal from "./Modal";
import Button from "./Button";
import DateField from "./DateField";
import { SelectInput, TextArea, TextInput } from "./FormControls";

// Create or edit a task across personal workspaces, projects, calendars, and team Kanban boards.
export default function TaskFormModal({
  open,
  task = null,
  initialDate = "",
  initialTime = "",
  projectId = null,
  projects = [],
  departmentId = null,
  teamId = null,
  columnId = null,
  defaultStatus = "todo",
  members = [],
  onSaved,
  onClose,
}) {
  const t = useTranslations();
  const { createTask, updateTask } = useTasks();
  const { can } = usePermissions();
  const { showToast } = useToast();

  const canAssign = members.length > 0 && can(PERMISSIONS.TASK_ASSIGN);

  const [values, setValues] = useState({
    title: "",
    description: "",
    dueDate: "",
    dueTime: "",
    priority: "medium",
    status: "todo",
    projectId: "",
    assigneeId: "",
  });
  const [errors, setErrors] = useState({});
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setValues({
      title: task?.title ?? "",
      description: task?.description ?? "",
      dueDate: task?.dueDate ?? initialDate ?? "",
      dueTime: task?.dueTime ?? initialTime ?? "",
      priority: task?.priority ?? "medium",
      status: task?.status ?? defaultStatus ?? "todo",
      projectId: task?.projectId ?? projectId ?? "",
      assigneeId: task?.assigneeId ?? "",
    });
    setErrors({});
    setDirty(false);
    setSaving(false);
  }, [open, task, initialDate, initialTime, projectId, defaultStatus]);

  const setField = (key, val) => {
    setValues((prev) => ({
      ...prev,
      [key]: val,
      ...(key === "dueDate" && !val ? { dueTime: "" } : {}),
    }));
    setDirty(true);
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  // Validates and saves the task with duplicate-request protection.
  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;
    const fieldErrors = validateTaskValues(values);
    if (Object.keys(fieldErrors).length > 0) {
      setErrors(fieldErrors);
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...values,
        projectId: values.projectId || projectId || null,
        assigneeId: values.assigneeId || null,
      };

      if (task) {
        await updateTask(task.id, payload);
        showToast(t("tasks.updated"));
      } else {
        await createTask({
          ...payload,
          departmentId,
          teamId,
          columnId: columnId || payload.status,
        });
        showToast(t("tasks.created"));
      }
      await onSaved?.();
      onClose();
    } catch (err) {
      showToast(t(getErrorMessageKey(err)), { type: "error" });
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      title={task ? t("tasks.edit") : t("tasks.add")}
      onClose={onClose}
      isDirty={dirty && !saving}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            {t("common.cancel")}
          </Button>
          <Button variant="primary" type="submit" form="task-form" loading={saving}>
            {t("common.save")}
          </Button>
        </>
      }
    >
      <form id="task-form" className="form-grid" onSubmit={handleSubmit}>
        <TextInput
          className="form-grid__full"
          label={t("tasks.titleLabel")}
          placeholder={t("tasks.titlePlaceholder")}
          value={values.title}
          onChange={(e) => setField("title", e.target.value)}
          error={errors.title ? t(errors.title) : ""}
          autoFocus
        />
        <TextArea
          className="form-grid__full"
          label={t("tasks.descriptionLabel")}
          optional
          value={values.description}
          onChange={(e) => setField("description", e.target.value)}
        />
        <DateField
          className="form-grid__full"
          label={t("tasks.dueDate")}
          optional
          value={values.dueDate}
          onChange={(iso) => setField("dueDate", iso)}
          error={errors.dueDate ? t(errors.dueDate) : ""}
        />
        <TextInput
          type="time"
          dir="ltr"
          label={t("tasks.dueTime")}
          optional
          disabled={!values.dueDate}
          value={values.dueTime}
          onChange={(e) => setField("dueTime", e.target.value)}
          error={errors.dueTime ? t(errors.dueTime) : ""}
        />
        <SelectInput
          label={t("tasks.priority")}
          value={values.priority}
          onChange={(e) => setField("priority", e.target.value)}
          options={TASK_PRIORITIES.map((p) => ({ value: p, label: t(`tasks.priorities.${p}`) }))}
        />
        {!columnId && (
          <SelectInput
            className="form-grid__full"
            label={t("tasks.status")}
            value={values.status}
            onChange={(e) => setField("status", e.target.value)}
            options={TASK_STATUSES.map((s) => ({ value: s, label: t(`tasks.statuses.${s}`) }))}
          />
        )}
        {projects.length > 0 && (
          <SelectInput
            className="form-grid__full"
            label={t("projects.projectField")}
            optional
            value={values.projectId}
            onChange={(e) => setField("projectId", e.target.value)}
            options={[
              { value: "", label: t("projects.noProject") },
              ...projects.map((p) => ({ value: p.id, label: p.name })),
            ]}
          />
        )}
        {canAssign && (
          <SelectInput
            className="form-grid__full"
            label={t("kanban.assignee")}
            optional
            value={values.assigneeId}
            onChange={(e) => setField("assigneeId", e.target.value)}
            options={[
              { value: "", label: t("kanban.unassigned") },
              ...members.map((m) => ({ value: m.userId, label: m.name })),
            ]}
          />
        )}
      </form>
    </Modal>
  );
}
