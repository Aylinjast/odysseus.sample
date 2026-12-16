"use client";

import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import { getErrorMessageKey } from "@/utils/errors";
import Modal from "./Modal";
import Button from "./Button";
import DateField from "./DateField";
import { SelectInput, TextArea, TextInput } from "./FormControls";

const PROJECT_STATUSES = ["planning", "active", "onHold", "completed"];

// Reusable Create/Edit Project modal with Jalali DateField and duplicate-submit protection.
export default function ProjectFormModal({ open, project = null, onSubmit, onClose }) {
  const t = useTranslations();
  const formId = useId();

  const [values, setValues] = useState({
    name: "",
    description: "",
    status: "active",
    dueDate: "",
  });
  const [error, setError] = useState("");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setValues({
      name: project?.name ?? "",
      description: project?.description ?? "",
      status: project?.status ?? "active",
      dueDate: project?.dueDate ?? "",
    });
    setError("");
    setDirty(false);
    setSaving(false);
  }, [open, project]);

  const setField = (key, val) => {
    setValues((prev) => ({ ...prev, [key]: val }));
    setDirty(true);
    if (key === "name" && error) setError("");
  };

  // Validates required project name and submits once without duplicate requests.
  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;
    if (!values.name.trim()) {
      setError(t("validation.required"));
      return;
    }

    setSaving(true);
    setError("");
    try {
      await onSubmit({
        name: values.name.trim(),
        description: values.description.trim(),
        status: values.status,
        dueDate: values.dueDate || null,
      });
      onClose();
    } catch (err) {
      setError(t(getErrorMessageKey(err)));
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      title={project ? t("projects.edit") : t("projects.create")}
      onClose={onClose}
      isDirty={dirty && !saving}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            {t("common.cancel")}
          </Button>
          <Button variant="primary" type="submit" form={formId} loading={saving}>
            {project ? t("common.save") : t("common.create")}
          </Button>
        </>
      }
    >
      <form id={formId} className="vertical-stack" onSubmit={handleSubmit}>
        <TextInput
          label={t("projects.nameLabel")}
          placeholder={t("projects.namePlaceholder")}
          value={values.name}
          onChange={(e) => setField("name", e.target.value)}
          error={error}
          autoFocus
        />
        <TextArea
          label={t("projects.descriptionLabel")}
          optional
          value={values.description}
          onChange={(e) => setField("description", e.target.value)}
        />
        <SelectInput
          label={t("projects.statusLabel")}
          value={values.status}
          onChange={(e) => setField("status", e.target.value)}
          options={PROJECT_STATUSES.map((s) => ({
            value: s,
            label: t(`projects.statuses.${s}`),
          }))}
        />
        <DateField
          label={t("projects.dueDateLabel")}
          optional
          value={values.dueDate}
          onChange={(iso) => setField("dueDate", iso)}
        />
      </form>
    </Modal>
  );
}
