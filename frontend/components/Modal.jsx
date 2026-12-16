"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { useAppLocale } from "@/i18n/I18nProvider";
import Button from "./Button";
import Icon from "./Icon";

// Accessible modal with close (X), Esc key, backdrop click, and unsaved-changes confirmation guard.
export default function Modal({
  open,
  title,
  onClose,
  isDirty = false,
  wide = false,
  footer = null,
  children,
}) {
  const t = useTranslations("common");
  const { dir } = useAppLocale();
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const requestClose = useCallback(() => {
    if (isDirty) {
      setConfirmDiscard(true);
      return;
    }
    onClose?.();
  }, [isDirty, onClose]);

  useEffect(() => {
    if (!open) {
      setConfirmDiscard(false);
      return undefined;
    }
    const handleKeyDown = (event) => {
      if (event.key !== "Escape") return;
      if (confirmDiscard) {
        setConfirmDiscard(false);
      } else {
        requestClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, confirmDiscard, requestClose]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      dir={dir}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
    >
      <div className={`modal ${wide ? "modal--wide" : ""}`.trim()} role="dialog" aria-modal="true">
        <div className="modal__header">
          <h2 className="modal__title">{confirmDiscard ? t("unsavedChangesTitle") : title}</h2>
          <Button
            variant="ghost"
            size="sm"
            iconOnly
            aria-label={t("close")}
            onClick={confirmDiscard ? () => setConfirmDiscard(false) : requestClose}
          >
            <Icon name="close" />
          </Button>
        </div>

        {confirmDiscard ? (
          <>
            <div className="modal__body">
              <p className="text-secondary">{t("unsavedChangesMessage")}</p>
            </div>
            <div className="modal__footer">
              <Button variant="secondary" onClick={() => setConfirmDiscard(false)}>
                {t("keepEditing")}
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  setConfirmDiscard(false);
                  onClose?.();
                }}
              >
                {t("discard")}
              </Button>
            </div>
          </>
        ) : (
          <>
            <div className="modal__body">{children}</div>
            {footer && <div className="modal__footer">{footer}</div>}
          </>
        )}
      </div>
    </div>
  );
}

// Reusable confirmation modal (delete task, sign out, etc.).
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  danger = false,
  loading = false,
  onConfirm,
  onCancel,
}) {
  const t = useTranslations("common");

  return (
    <Modal
      open={open}
      title={title}
      onClose={onCancel}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={loading}>
            {t("cancel")}
          </Button>
          <Button variant={danger ? "danger" : "primary"} onClick={onConfirm} loading={loading}>
            {confirmLabel || t("confirm")}
          </Button>
        </>
      }
    >
      <p className="text-secondary">{message}</p>
    </Modal>
  );
}
