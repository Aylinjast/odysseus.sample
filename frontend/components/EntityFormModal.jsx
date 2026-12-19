"use client";

import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import { useFormatters } from "@/i18n/useFormatters";
import { getErrorMessageKey } from "@/utils/errors";
import Modal from "./Modal";
import Button from "./Button";
import { TextArea, TextInput } from "./FormControls";

// Reusable create/edit dialog for organizations and departments with optional rapid multi-add.
export default function EntityFormModal({
  open,
  title,
  nameLabel,
  namePlaceholder = "",
  descriptionLabel,
  submitLabel,
  allowCreateAnother = false,
  initialValues = { name: "", description: "" },
  onSubmit,
  onClose,
}) {
  const t = useTranslations();
  const fmt = useFormatters();
  const formId = useId();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [addedCount, setAddedCount] = useState(0);

  const initialName = initialValues?.name ?? "";
  const initialDescription = initialValues?.description ?? "";

  useEffect(() => {
    if (!open) return;
    setName(initialName);
    setDescription(initialDescription);
    setError("");
    setSubmitting(false);
    setAddedCount(0);
  }, [open, initialName, initialDescription]);

  const isDirty = name !== initialName || description !== initialDescription;

  // Submits trimmed values and optionally resets fields to create another item immediately.
  const submitEntity = async ({ keepOpen = false } = {}) => {
    if (submitting) return;
    if (!name.trim()) {
      setError(t("validation.required"));
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      await onSubmit({ name: name.trim(), description: description.trim() });
      if (keepOpen) {
        setName("");
        setDescription("");
        setAddedCount((c) => c + 1);
        setSubmitting(false);
      } else {
        onClose();
      }
    } catch (err) {
      setError(t(getErrorMessageKey(err)));
      setSubmitting(false);
    }
  };

  // Handles standard Enter/primary submit.
  const handleSubmit = (event) => {
    event.preventDefault();
    submitEntity({ keepOpen: false });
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
          {allowCreateAnother && (
            <Button
              variant="secondary"
              type="button"
              disabled={submitting}
              onClick={() => submitEntity({ keepOpen: true })}
            >
              {t("organizations.saveAndAddAnother")}
            </Button>
          )}
          <Button variant="primary" type="submit" form={formId} loading={submitting}>
            {submitLabel || t("common.save")}
          </Button>
        </>
      }
    >
      <form id={formId} className="vertical-stack" onSubmit={handleSubmit}>
        {addedCount > 0 && (
          <div className="inline-stack">
            <span className="badge badge--active">
              {t("organizations.addedCountBadge", { count: fmt.number(addedCount) })}
            </span>
          </div>
        )}
        <TextInput
          key={addedCount}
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
