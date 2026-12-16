"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useWorkspace } from "@/context/WorkspaceContext";
import { useToast } from "@/context/ToastContext";
import { USE_MOCK } from "@/services/apiClient";
import { getErrorMessageKey } from "@/utils/errors";
import Modal from "./Modal";
import Button from "./Button";
import { TextArea, TextInput } from "./FormControls";

// Renders Create Organization and Join Organization modals once inside the AppShell.
export default function WorkspaceModals() {
  const t = useTranslations();
  const { modal, closeModal, createOrganization, joinOrganization } = useWorkspace();
  const { showToast } = useToast();

  const [orgName, setOrgName] = useState("");
  const [orgDesc, setOrgDesc] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const resetAndClose = () => {
    setOrgName("");
    setOrgDesc("");
    setInviteCode("");
    setError("");
    setSubmitting(false);
    closeModal();
  };

  const handleCreate = async (event) => {
    event.preventDefault();
    if (!orgName.trim()) {
      setError(t("validation.required"));
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const ws = await createOrganization({ name: orgName, description: orgDesc });
      showToast(t("workspace.createModal.created", { name: ws.name }));
      resetAndClose();
    } catch (err) {
      setError(t(getErrorMessageKey(err)));
      setSubmitting(false);
    }
  };

  const handleJoin = async (event) => {
    event.preventDefault();
    if (!inviteCode.trim()) {
      setError(t("validation.required"));
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const result = await joinOrganization({ code: inviteCode });
      showToast(
        result.workspace
          ? t("workspace.switchedTo", { name: result.workspace.name })
          : t("workspace.joinModal.requestSent")
      );
      resetAndClose();
    } catch (err) {
      setError(t(getErrorMessageKey(err)));
      setSubmitting(false);
    }
  };

  return (
    <>
      <Modal
        open={modal === "create"}
        title={t("workspace.createModal.title")}
        onClose={resetAndClose}
        isDirty={Boolean(orgName.trim() || orgDesc.trim())}
        footer={
          <>
            <Button variant="secondary" onClick={resetAndClose} disabled={submitting}>
              {t("common.cancel")}
            </Button>
            <Button variant="primary" type="submit" form="create-org-form" loading={submitting}>
              {t("workspace.createModal.submit")}
            </Button>
          </>
        }
      >
        <form id="create-org-form" className="vertical-stack" onSubmit={handleCreate}>
          <TextInput
            label={t("workspace.createModal.nameLabel")}
            placeholder={t("workspace.createModal.namePlaceholder")}
            value={orgName}
            onChange={(e) => {
              setOrgName(e.target.value);
              if (error) setError("");
            }}
            error={error}
            autoFocus
          />
          <TextArea
            label={t("workspace.createModal.descriptionLabel")}
            optional
            placeholder={t("workspace.createModal.descriptionPlaceholder")}
            value={orgDesc}
            onChange={(e) => setOrgDesc(e.target.value)}
          />
        </form>
      </Modal>

      <Modal
        open={modal === "join"}
        title={t("workspace.joinModal.title")}
        onClose={resetAndClose}
        isDirty={Boolean(inviteCode.trim())}
        footer={
          <>
            <Button variant="secondary" onClick={resetAndClose} disabled={submitting}>
              {t("common.cancel")}
            </Button>
            <Button variant="primary" type="submit" form="join-org-form" loading={submitting}>
              {t("workspace.joinModal.submit")}
            </Button>
          </>
        }
      >
        <form id="join-org-form" className="vertical-stack" onSubmit={handleJoin}>
          <p className="text-secondary">{t("workspace.joinModal.description")}</p>
          {USE_MOCK && <div className="auth-banner">{t("workspace.joinModal.demoCodeHint")}</div>}
          <TextInput
            label={t("workspace.joinModal.codeLabel")}
            placeholder="ODY-DEMO"
            dir="ltr"
            value={inviteCode}
            onChange={(e) => {
              setInviteCode(e.target.value);
              if (error) setError("");
            }}
            error={error}
            autoFocus
          />
        </form>
      </Modal>
    </>
  );
}
