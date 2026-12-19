"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useAuth } from "@/context/AuthContext";
import { useWorkspace } from "@/context/WorkspaceContext";
import { usePreferences } from "@/context/PreferencesContext";
import { useToast } from "@/context/ToastContext";
import { useFormatters } from "@/i18n/useFormatters";
import { useBeforeUnload } from "@/hooks/useBeforeUnload";
import { getProfileCompletion } from "@/utils/profile";
import { validateOptionalPhone } from "@/utils/validation";
import { readImageAsDataUrl, validateImageFile } from "@/utils/image";
import { SUPPORTED_TIME_ZONES, getTimeZoneOffsetLabel } from "@/utils/timezone";
import { getErrorMessageKey } from "@/utils/errors";
import Avatar from "@/components/Avatar";
import Button from "@/components/Button";
import Icon from "@/components/Icon";
import { PhoneInput, SelectInput, TextArea, TextInput } from "@/components/FormControls";
import { ConfirmDialog } from "@/components/Modal";

const PROFILE_FORM_FIELDS = [
  "firstName",
  "lastName",
  "displayName",
  "email",
  "phone",
  "jobTitle",
  "bio",
  "avatarUrl",
];

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Extracts editable profile fields from the user object with safe defaults.
function extractProfileForm(user) {
  return Object.fromEntries(
    PROFILE_FORM_FIELDS.map((field) => [field, user?.[field] ?? (field === "avatarUrl" ? null : "")])
  );
}

// Validates an optional email input and returns a translation error key or null.
function validateOptionalEmail(value) {
  const trimmed = String(value ?? "").trim();
  if (!trimmed) return null;
  return EMAIL_PATTERN.test(trimmed) ? null : "validation.invalidEmail";
}

// Full profile page with editable email/phone, live dirty tracking, and unsaved-changes guard.
export default function ProfilePage() {
  const router = useRouter();
  const t = useTranslations();
  const { user, updateProfile, signOut } = useAuth();
  const { organizations } = useWorkspace();
  const { timeZone, updatePreference } = usePreferences();
  const { showToast } = useToast();
  const fmt = useFormatters();
  const fileInputRef = useRef(null);

  const savedSnapshotKey = JSON.stringify(extractProfileForm(user));
  const savedSnapshot = useMemo(() => JSON.parse(savedSnapshotKey), [savedSnapshotKey]);

  const [form, setForm] = useState(savedSnapshot);
  const [phoneError, setPhoneError] = useState("");
  const [emailError, setEmailError] = useState("");
  const [saving, setSaving] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);

  useEffect(() => {
    setForm(savedSnapshot);
  }, [savedSnapshot]);

  const isDirty = Boolean(user) && JSON.stringify(form) !== savedSnapshotKey;
  useBeforeUnload(isDirty);

  if (!user) return null;

  const completion = getProfileCompletion({ ...user, ...form });

  // Navigates back or prompts when there are unsaved changes.
  const handleBack = () => {
    if (isDirty) {
      setConfirmLeaveOpen(true);
      return;
    }
    router.back();
  };

  // Reads and validates a newly selected avatar image file.
  const handleAvatarChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const errKey = validateImageFile(file);
    if (errKey) {
      showToast(t(errKey), { type: "error" });
      return;
    }
    try {
      const dataUrl = await readImageAsDataUrl(file);
      setForm((prev) => ({ ...prev, avatarUrl: dataUrl }));
    } catch {
      showToast(t("profile.avatarInvalid"), { type: "error" });
    }
  };

  // Validates phone and email locally, then persists profile updates to the backend.
  const handleSave = async (event) => {
    event.preventDefault();
    if (saving) return;

    const pErr = validateOptionalPhone(form.phone);
    const eErr = validateOptionalEmail(form.email);
    setPhoneError(pErr ? t(pErr) : "");
    setEmailError(eErr ? t(eErr) : "");
    if (pErr || eErr) return;

    setSaving(true);
    try {
      await updateProfile({
        ...form,
        email: form.email.trim().toLowerCase(),
        onboardingCompleted: true,
      });
      showToast(t("profile.saved"));
    } catch (err) {
      const msgKey = getErrorMessageKey(err);
      if (err?.code === "email_taken") {
        setEmailError(t("auth.emailTaken"));
      } else if (err?.code === "phone_taken") {
        setPhoneError(t(msgKey));
      }
      showToast(t(msgKey), { type: "error" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page">
      <div className="page__top">
        <Button variant="ghost" size="sm" onClick={handleBack}>
          <Icon name="arrowLeft" />
          <span>{t("common.back")}</span>
        </Button>
      </div>

      <div className="page__header">
        <div>
          <h1 className="page__title">{t("profile.title")}</h1>
          <p className="page__subtitle">
            {t("profile.completion", { percent: fmt.percent(completion.fraction) })}
          </p>
        </div>
      </div>

      <form onSubmit={handleSave} className="vertical-stack">
        <section className="card" id="personal-info">
          <div className="card__header">
            <h2 className="card__title">{t("profile.personalInfo")}</h2>
          </div>
          <div className="card__body vertical-stack">
            <div className="profile-avatar-row">
              <Avatar user={{ ...user, ...form }} size="xl" />
              <div className="profile-avatar-row__actions">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={handleAvatarChange}
                />
                <Button variant="secondary" size="sm" onClick={() => fileInputRef.current?.click()}>
                  {t("profile.changeAvatar")}
                </Button>
                {form.avatarUrl && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setForm((prev) => ({ ...prev, avatarUrl: null }))}
                  >
                    {t("profile.removeAvatar")}
                  </Button>
                )}
              </div>
            </div>

            <div className="form-grid">
              <TextInput
                label={t("profile.firstName")}
                value={form.firstName}
                onChange={(e) => setForm((prev) => ({ ...prev, firstName: e.target.value }))}
              />
              <TextInput
                label={t("profile.lastName")}
                value={form.lastName}
                onChange={(e) => setForm((prev) => ({ ...prev, lastName: e.target.value }))}
              />
              <TextInput
                label={t("profile.displayName")}
                value={form.displayName}
                onChange={(e) => setForm((prev) => ({ ...prev, displayName: e.target.value }))}
              />
              <PhoneInput
                label={t("profile.phone")}
                optional
                value={form.phone}
                onChange={(val) => {
                  setForm((prev) => ({ ...prev, phone: val }));
                  if (phoneError) setPhoneError("");
                }}
                error={phoneError}
              />
            </div>
          </div>
        </section>

        <section className="card">
          <div className="card__header">
            <h2 className="card__title">{t("profile.professionalInfo")}</h2>
          </div>
          <div className="card__body">
            <div className="form-grid">
              <TextInput
                label={t("profile.jobTitle")}
                optional
                value={form.jobTitle}
                onChange={(e) => setForm((prev) => ({ ...prev, jobTitle: e.target.value }))}
              />
              <TextInput
                label={t("profile.email")}
                type="email"
                dir="ltr"
                optional
                placeholder={t("auth.emailPlaceholder")}
                value={form.email}
                onChange={(e) => {
                  setForm((prev) => ({ ...prev, email: e.target.value }));
                  if (emailError) setEmailError("");
                }}
                error={emailError}
              />
              <TextArea
                className="form-grid__full"
                label={t("profile.bio")}
                optional
                placeholder={t("profile.bioPlaceholder")}
                value={form.bio}
                onChange={(e) => setForm((prev) => ({ ...prev, bio: e.target.value }))}
              />
            </div>

            <div className="form-actions">
              <Button
                variant="secondary"
                onClick={() => {
                  setForm(savedSnapshot);
                  setPhoneError("");
                  setEmailError("");
                }}
                disabled={!isDirty || saving}
              >
                {t("common.cancel")}
              </Button>
              <Button variant="primary" type="submit" disabled={!isDirty || saving} loading={saving}>
                {saving ? t("common.saving") : t("common.save")}
              </Button>
            </div>
          </div>
        </section>
      </form>

      <section className="card">
        <div className="card__header">
          <h2 className="card__title">{t("profile.organizationalRoles")}</h2>
        </div>
        <div className="card__body">
          <p className="text-secondary" style={{ marginBottom: 12 }}>
            {t("profile.organizationalRolesHint")}
          </p>
          {organizations.length === 0 ? (
            <p className="text-muted">{t("profile.noRoles")}</p>
          ) : (
            <div className="readonly-list">
              {organizations.map((org) => (
                <div key={org.id} className="readonly-list__item">
                  <strong>{org.name}</strong>
                  <span className="badge">{t(`workspace.roles.${org.role}`)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="card">
        <div className="card__header">
          <h2 className="card__title">{t("profile.accountSettings")}</h2>
        </div>
        <div className="card__body">
          <div className="settings-row">
            <div className="settings-row__text">
              <span className="settings-row__title">{t("profile.timezone")}</span>
              <span className="settings-row__description">{t("settings.timezoneDescription")}</span>
            </div>
            <div style={{ minWidth: 220 }}>
              <SelectInput
                value={timeZone}
                onChange={(e) => updatePreference("timeZone", e.target.value)}
                options={SUPPORTED_TIME_ZONES.map((tz) => ({
                  value: tz,
                  label: `${tz} (${getTimeZoneOffsetLabel(tz, fmt.locale)})`,
                }))}
              />
            </div>
          </div>

          <div className="settings-row">
            <div className="settings-row__text">
              <span className="settings-row__title">{t("auth.signOut")}</span>
              <span className="settings-row__description">{t("auth.signOutConfirmMessage")}</span>
            </div>
            <Button variant="danger" size="sm" onClick={() => setSignOutOpen(true)}>
              <Icon name="logout" />
              <span>{t("auth.signOut")}</span>
            </Button>
          </div>
        </div>
      </section>

      <ConfirmDialog
        open={confirmLeaveOpen}
        title={t("common.unsavedChangesTitle")}
        message={t("common.unsavedChangesMessage")}
        confirmLabel={t("common.discard")}
        danger
        onConfirm={() => {
          setConfirmLeaveOpen(false);
          router.back();
        }}
        onCancel={() => setConfirmLeaveOpen(false)}
      />

      <ConfirmDialog
        open={signOutOpen}
        title={t("auth.signOutConfirmTitle")}
        message={t("auth.signOutConfirmMessage")}
        confirmLabel={t("auth.signOut")}
        danger
        onConfirm={async () => {
          await signOut();
          router.replace("/login");
        }}
        onCancel={() => setSignOutOpen(false)}
      />
    </div>
  );
}
