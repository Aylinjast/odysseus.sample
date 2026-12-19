"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { getErrorMessageKey } from "@/utils/errors";
import Modal from "./Modal";
import Button from "./Button";
import TeamMemberPicker from "./TeamMemberPicker";

// Dedicated modal for managing the members assigned to an existing team.
export default function TeamMembersModal({
  open,
  team,
  members = [],
  onSave,
  onClose,
}) {
  const t = useTranslations();
  const [selectedIds, setSelectedIds] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const initialKey = JSON.stringify(Array.isArray(team?.memberIds) ? team.memberIds : []);

  useEffect(() => {
    if (!open) return;
    setSelectedIds(JSON.parse(initialKey));
    setSaving(false);
    setError("");
  }, [open, initialKey]);

  const isDirty = JSON.stringify(selectedIds) !== initialKey;

  // Persists the updated member IDs for the active team.
  const handleSave = async () => {
    if (saving || !team) return;
    setSaving(true);
    setError("");
    try {
      await onSave(selectedIds);
      onClose();
    } catch (err) {
      setError(t(getErrorMessageKey(err)));
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      title={t("organizations.manageTeamMembers")}
      onClose={onClose}
      isDirty={isDirty && !saving}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            {t("common.cancel")}
          </Button>
          <Button variant="primary" onClick={handleSave} loading={saving}>
            {t("common.save")}
          </Button>
        </>
      }
    >
      <div className="vertical-stack">
        {error && <p className="field__error">{error}</p>}
        <p className="text-secondary" style={{ fontSize: 13 }}>
          {t("organizations.teamMembersHint")}
        </p>
        <TeamMemberPicker members={members} selectedIds={selectedIds} onChange={setSelectedIds} />
      </div>
    </Modal>
  );
}
