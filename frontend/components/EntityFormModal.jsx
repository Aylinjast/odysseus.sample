"use client";

import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import { getErrorMessageKey } from "@/utils/errors";
import Modal from "./Modal";
import Button from "./Button";
import { TextArea, TextInput } from "./FormControls";

// Reusable create/edit dialog for organizations, departments, and teams (DRY + duplicate-submit guard).
export default function EntityFormModal({
  open,
  title,
  nameLabel,
  namePlaceholder = "",
  descriptionLabel,
  submitLabel,
  initialValues = { name: "", description: "" },
  onSubmit,
  onClose,
}) {
  const t = useTranslations();
  const formId = useId();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const initialName = initialValues?.name ?? "";
  const initialDescription = initialValues?.description ?? "";

  useEffect(() => {
    if (!open) return;
    setName(initialName);
    setDescription(initialDescription);
    setError("");
    setSubmitting(false);
  }, [open, initialName, initialDescription]);

  const isDirty = name !== initialName || description !== initialDescription;

  // Validates required name and submits trimmed values while preventing duplicate requests.
  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting) return;
    if (!name.trim()) {
      setError(t("validation.required"));
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      await onSubmit({ name: name.trim(), description: description.trim() });
      onClose();
    } catch (err) {
      setError(t(getErrorMessageKey(err)));
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      title={title}
      onClose={onClose}
      isDirty={isDirty && !submitting}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            {t("common.cancel")}
          </Button>
          <Button variant="primary" type="submit" form={formId} loading={submitting}>
            {submitLabel || t("common.save")}
          </Button>
        </>
      }
    >
      <form id={formId} className="vertical-stack" onSubmit={handleSubmit}>
        <TextInput
          label={nameLabel}
          placeholder={namePlaceholder}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (error) setError("");
          }}
          error={error}
          autoFocus
        />
        <TextArea
          label={descriptionLabel}
          optional
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </form>
    </Modal>
  );
}
