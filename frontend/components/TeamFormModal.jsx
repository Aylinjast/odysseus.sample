"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { useFormatters } from "@/i18n/useFormatters";
import { getErrorMessageKey } from "@/utils/errors";
import Modal from "./Modal";
import Button from "./Button";
import { SelectInput, TextArea, TextInput } from "./FormControls";
import TeamMemberPicker from "./TeamMemberPicker";

// Create/Edit modal for teams supporting optional department (null = standalone), multi-member selection, and rapid multi-add.
export default function TeamFormModal({
  open,
  team = null,
  defaultDepartmentId = null,
  departments = [],
  members = [],
  onSubmit,
  onClose,
}) {
  const t = useTranslations();
  const fmt = useFormatters();
  const formId = useId();
  const isEdit = Boolean(team);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [memberIds, setMemberIds] = useState([]);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [addedCount, setAddedCount] = useState(0);

  const initialKey = useMemo(
    () =>
      JSON.stringify({
        name: team?.name ?? "",
        description: team?.description ?? "",
        departmentId: team ? team.departmentId ?? "" : defaultDepartmentId ?? "",
        memberIds: Array.isArray(team?.memberIds) ? team.memberIds : [],
      }),
    [team, defaultDepartmentId]
  );

  useEffect(() => {
    if (!open) return;
    const init = JSON.parse(initialKey);
    setName(init.name);
    setDescription(init.description);
    setDepartmentId(init.departmentId);
    setMemberIds(init.memberIds);
    setError("");
    setSubmitting(false);
    setAddedCount(0);
  }, [open, initialKey]);

  const currentKey = JSON.stringify({ name, description, departmentId, memberIds });
  const isDirty = currentKey !== initialKey;

  const departmentOptions = useMemo(
    () => [
      { value: "", label: t("organizations.noDepartmentOption") },
      ...departments.map((d) => ({ value: d.id, label: d.name })),
    ],
    [departments, t]
  );

  // Validates and submits the team form, optionally keeping the modal open for adding another team.
  const submitTeam = async ({ keepOpen = false } = {}) => {
    if (submitting) return;
    if (!name.trim()) {
      setError(t("validation.required"));
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      await onSubmit({
        name: name.trim(),
        description: description.trim(),
        departmentId: departmentId || null,
        memberIds,
      });
      if (keepOpen) {
        setName("");
        setDescription("");
        setMemberIds([]);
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

  // Handles Enter/primary submit.
  const handleSubmit = (event) => {
    event.preventDefault();
    submitTeam({ keepOpen: false });
  };

  return (
    <Modal
      open={open}
      title={isEdit ? t("organizations.editTeam") : t("organizations.createTeam")}
      onClose={onClose}
      isDirty={isDirty && !submitting}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            {t("common.cancel")}
          </Button>
          {!isEdit && (
            <Button
              variant="secondary"
              type="button"
              disabled={submitting}
              onClick={() => submitTeam({ keepOpen: true })}
            >
              {t("organizations.saveAndAddAnother")}
            </Button>
          )}
          <Button variant="primary" type="submit" form={formId} loading={submitting}>
            {isEdit ? t("common.save") : t("common.create")}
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
          label={t("organizations.teamName")}
          placeholder={t("organizations.teamPlaceholder")}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (error) setError("");
          }}
          error={error}
          autoFocus
        />

        <TextArea
          label={t("organizations.teamDescription")}
          optional
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />

        <SelectInput
          label={t("organizations.departmentOptional")}
          optional
          value={departmentId}
          onChange={(e) => setDepartmentId(e.target.value)}
          options={departmentOptions}
        />

        <div className="field">
          <label className="field__label">{t("organizations.teamMembers")}</label>
          <p className="text-secondary" style={{ fontSize: 12, marginBottom: 8 }}>
            {t("organizations.teamMembersHint")}
          </p>
          <TeamMemberPicker members={members} selectedIds={memberIds} onChange={setMemberIds} />
        </div>
      </form>
    </Modal>
  );
}
