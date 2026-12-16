"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useAuth } from "@/context/AuthContext";
import Modal from "./Modal";
import Button from "./Button";

// Shown only on a user's very first login until completed or dismissed once.
export default function OnboardingProfileModal() {
  const router = useRouter();
  const t = useTranslations("onboarding");
  const { user, completeOnboarding } = useAuth();
  const [saving, setSaving] = useState(false);

  if (!user || user.onboardingCompleted) return null;

  const dismiss = async (navigateToProfile = false) => {
    setSaving(true);
    try {
      await completeOnboarding();
      if (navigateToProfile) router.push("/profile");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      title={t("title")}
      onClose={() => dismiss(false)}
      footer={
        <>
          <Button variant="secondary" onClick={() => dismiss(false)} disabled={saving}>
            {t("later")}
          </Button>
          <Button variant="primary" onClick={() => dismiss(true)} loading={saving}>
            {t("completeNow")}
          </Button>
        </>
      }
    >
      <p className="text-secondary">{t("message")}</p>
    </Modal>
  );
}
