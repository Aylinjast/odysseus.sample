"use client";

import { useTranslations } from "next-intl";
import { useWorkspace } from "@/context/WorkspaceContext";
import { WORKSPACE_TYPES } from "@/models/constants";
import JalaliCalendar from "@/components/JalaliCalendar";

export default function CalendarPage() {
  const t = useTranslations();
  const { activeWorkspace } = useWorkspace();
  const wsLabel =
    activeWorkspace.type === WORKSPACE_TYPES.PERSONAL
      ? t("calendar.personalWorkspaceLabel")
      : activeWorkspace.name;

  return (
    <div className="page">
      <div className="page__header">
        <div>
          <h1 className="page__title">{t("calendar.title")}</h1>
          <p className="page__subtitle">{t("dashboard.workspaceSummary", { name: wsLabel })}</p>
        </div>
      </div>

      <JalaliCalendar />
    </div>
  );
}
