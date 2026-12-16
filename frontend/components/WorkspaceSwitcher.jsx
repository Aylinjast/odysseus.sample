"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useWorkspace } from "@/context/WorkspaceContext";
import { useToast } from "@/context/ToastContext";
import { useClickOutside } from "@/hooks/useClickOutside";
import { PERSONAL_WORKSPACE_ID, WORKSPACE_TYPES } from "@/models/constants";
import Button from "./Button";
import Icon from "./Icon";

// Global workspace switcher with explicit close (X) button inside dropdown menu.
export default function WorkspaceSwitcher({ collapsed = false }) {
  const t = useTranslations("workspace");
  const tCommon = useTranslations("common");
  const {
    workspaces,
    activeWorkspace,
    selectWorkspace,
    openCreateOrganization,
    openJoinOrganization,
  } = useWorkspace();
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useClickOutside(containerRef, () => setOpen(false), open);

  const activeName =
    activeWorkspace.type === WORKSPACE_TYPES.PERSONAL ? t("personal") : activeWorkspace.name;

  const handleSelect = (id, label) => {
    selectWorkspace(id);
    showToast(t("switchedTo", { name: label }));
    setOpen(false);
  };

  return (
    <div className="workspace-switcher" ref={containerRef}>
      <button
        type="button"
        className="workspace-switcher__trigger"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="menu"
        title={collapsed ? `${t("current")}: ${activeName}` : undefined}
      >
        <span className="workspace-switcher__icon">
          {activeWorkspace.logoUrl ? (
            <img src={activeWorkspace.logoUrl} alt={activeName} />
          ) : (
            <Icon name={activeWorkspace.type === WORKSPACE_TYPES.PERSONAL ? "user" : "building"} />
          )}
        </span>
        <span className="workspace-switcher__text">
          <span className="workspace-switcher__caption">{t("current")}</span>
          <span className="workspace-switcher__name truncate">{activeName}</span>
        </span>
        <span className="workspace-switcher__chevron">
          <Icon name="chevronDown" />
        </span>
      </button>

      {open && (
        <div className="popover popover--above-start" role="menu">
          <div className="popover__header">
            <span>{t("current")}</span>
            <Button
              variant="ghost"
              size="sm"
              iconOnly
              aria-label={tCommon("close")}
              onClick={() => setOpen(false)}
            >
              <Icon name="close" />
            </Button>
          </div>
          <div className="menu-separator" />

          <button
            type="button"
            role="menuitem"
            className={`menu-item ${activeWorkspace.id === PERSONAL_WORKSPACE_ID ? "menu-item--active" : ""}`}
            onClick={() => handleSelect(PERSONAL_WORKSPACE_ID, t("personal"))}
          >
            <Icon name="user" />
            <span className="truncate">{t("personal")}</span>
          </button>

          <div className="menu-separator" />
          <div className="menu-section-title">{t("ownedOrganizations")}</div>
          {workspaces.owned.length === 0 ? (
            <div className="menu-item text-muted" style={{ cursor: "default" }}>
              {t("noOwned")}
            </div>
          ) : (
            workspaces.owned.map((org) => (
              <button
                key={org.id}
                type="button"
                role="menuitem"
                className={`menu-item ${activeWorkspace.id === org.id ? "menu-item--active" : ""}`}
                onClick={() => handleSelect(org.id, org.name)}
              >
                <Icon name="building" />
                <span className="truncate">{org.name}</span>
              </button>
            ))
          )}

          <div className="menu-separator" />
          <div className="menu-section-title">{t("memberOrganizations")}</div>
          {workspaces.member.length === 0 ? (
            <div className="menu-item text-muted" style={{ cursor: "default" }}>
              {t("noMember")}
            </div>
          ) : (
            workspaces.member.map((org) => (
              <button
                key={org.id}
                type="button"
                role="menuitem"
                className={`menu-item ${activeWorkspace.id === org.id ? "menu-item--active" : ""}`}
                onClick={() => handleSelect(org.id, org.name)}
              >
                <Icon name="building" />
                <span className="truncate">{org.name}</span>
              </button>
            ))
          )}

          <div className="menu-separator" />
          <button
            type="button"
            role="menuitem"
            className="menu-item"
            onClick={() => {
              setOpen(false);
              openCreateOrganization();
            }}
          >
            <Icon name="plus" />
            <span>{t("createOrganization")}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className="menu-item"
            onClick={() => {
              setOpen(false);
              openJoinOrganization();
            }}
          >
            <Icon name="users" />
            <span>{t("joinOrganization")}</span>
          </button>
        </div>
      )}
    </div>
  );
}
