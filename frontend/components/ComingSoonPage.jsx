"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import Icon from "./Icon";

// Clean translated placeholder for Phase 2 routes so sidebar navigation never breaks.
export default function ComingSoonPage({ titleKey }) {
  const t = useTranslations();
  const sectionName = t(titleKey);

  return (
    <div className="page">
      <div className="page__top">
        <Link href="/" className="btn btn--ghost btn--sm">
          <Icon name="arrowLeft" />
          <span>{t("common.backToDashboard")}</span>
        </Link>
      </div>

      <div className="card">
        <div className="empty-state">
          <span className="badge">{t("common.comingSoon")}</span>
          <h1 className="empty-state__title">{sectionName}</h1>
          <p>{t("common.comingSoonDescription", { section: sectionName })}</p>
        </div>
      </div>
    </div>
  );
}
