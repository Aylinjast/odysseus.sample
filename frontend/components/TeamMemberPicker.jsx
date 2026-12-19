"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { useFormatters } from "@/i18n/useFormatters";
import Avatar from "./Avatar";
import Button from "./Button";

// Reusable multi-select checklist of organization members with search and bulk toggle controls.
export default function TeamMemberPicker({ members = [], selectedIds = [], onChange }) {
  const t = useTranslations();
  const fmt = useFormatters();
  const [query, setQuery] = useState("");

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const filteredMembers = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return members;
    return members.filter((m) => {
      const name = String(m.name || "").toLowerCase();
      const email = String(m.email || "").toLowerCase();
      return name.includes(q) || email.includes(q);
    });
  }, [members, query]);

  // Toggles a single member ID inside the selection list.
  const toggleMember = (userId) => {
    if (selectedSet.has(userId)) {
      onChange(selectedIds.filter((id) => id !== userId));
    } else {
      onChange([...selectedIds, userId]);
    }
  };

  if (members.length === 0) {
    return <p className="text-muted">{t("organizations.noMembers")}</p>;
  }

  return (
    <div className="team-member-picker">
      <div className="team-member-picker__toolbar">
        <span className="badge">
          {t("organizations.membersCount", { count: fmt.number(selectedIds.length) })}
        </span>
        <div className="inline-stack">
          <Button
            variant="ghost"
            size="sm"
            type="button"
            onClick={() => onChange(members.map((m) => m.userId))}
            disabled={selectedIds.length === members.length}
          >
            {t("organizations.selectAllMembers")}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            type="button"
            onClick={() => onChange([])}
            disabled={selectedIds.length === 0}
          >
            {t("organizations.clearMemberSelection")}
          </Button>
        </div>
      </div>

      {members.length > 4 && (
        <input
          type="search"
          className="input"
          placeholder={t("organizations.searchMembersPlaceholder")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      )}

      <div className="team-member-picker__list">
        {filteredMembers.length === 0 ? (
          <p className="text-muted" style={{ padding: 12, fontSize: 13 }}>
            {t("organizations.noMatchingMembers")}
          </p>
        ) : (
          filteredMembers.map((member) => {
            const checked = selectedSet.has(member.userId);
            return (
              <label
                key={member.userId}
                className={`team-member-picker__item ${checked ? "team-member-picker__item--selected" : ""}`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleMember(member.userId)}
                />
                <Avatar user={{ displayName: member.name, avatarUrl: member.avatarUrl }} size="sm" />
                <div className="team-member-picker__meta">
                  <strong className="truncate">{member.name}</strong>
                  {member.email && (
                    <span className="text-secondary ltr-isolate truncate" style={{ fontSize: 12 }}>
                      {member.email}
                    </span>
                  )}
                </div>
                <span className="badge">{t(`workspace.roles.${member.role}`)}</span>
              </label>
            );
          })
        )}
      </div>
    </div>
  );
}
