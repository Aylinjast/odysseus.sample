"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { usePermissions } from "@/context/WorkspaceContext";
import { usePreferences } from "@/context/PreferencesContext";
import { getVisibleNavItems, isNavItemActive } from "@/utils/navigation";
import Icon from "./Icon";
import Button from "./Button";
import WorkspaceSwitcher from "./WorkspaceSwitcher";

// Persistent collapsible hamburger sidebar with dedicated mobile close (X) button.
export default function Sidebar({ collapsed, mobileOpen, onToggleCollapse, onCloseMobile }) {
  const pathname = usePathname();
  const tNav = useTranslations("navigation");
  const tCommon = useTranslations("common");
  const tHeader = useTranslations("header");
  const { workspaceType, role } = usePermissions();
  const { theme, updatePreference } = usePreferences();

  const visibleItems = getVisibleNavItems({ workspaceType, role });
  const mainItems = visibleItems.filter((item) => item.section === "main");
  const toolItems = visibleItems.filter((item) => item.section === "tools");
  const settingsActive = pathname === "/settings";

  return (
    <>
      {mobileOpen && <div className="sidebar-backdrop" onClick={onCloseMobile} aria-hidden="true" />}

      <aside
        className="sidebar"
        data-collapsed={collapsed ? "true" : "false"}
        data-open={mobileOpen ? "true" : "false"}
        aria-label={tCommon("appName")}
      >
        <div className="sidebar__header">
          <Link href="/" className="sidebar__brand" onClick={onCloseMobile}>
            <span className="sidebar__brand-mark">
              <Icon name="leaf" />
            </span>
            <span className="sidebar__brand-text truncate">{tCommon("appName")}</span>
          </Link>

          <Button
            variant="ghost"
            size="sm"
            iconOnly
            className="sidebar__collapse-btn"
            onClick={onToggleCollapse}
            aria-label={collapsed ? tHeader("expandSidebar") : tHeader("collapseSidebar")}
            title={collapsed ? tHeader("expandSidebar") : tHeader("collapseSidebar")}
          >
            <Icon name="menu" />
          </Button>

          <Button
            variant="ghost"
            size="sm"
            iconOnly
            className="sidebar__mobile-close"
            onClick={onCloseMobile}
            aria-label={tHeader("closeSidebar")}
          >
            <Icon name="close" />
          </Button>
        </div>

        <nav className="sidebar__nav">
          {mainItems.map((item) => {
            const label = tNav(item.labelKey);
            const active = isNavItemActive(item, pathname);
            return (
              <Link
                key={item.id}
                href={item.href}
                onClick={onCloseMobile}
                className={`sidebar__item ${active ? "sidebar__item--active" : ""}`}
                data-tooltip={label}
                aria-current={active ? "page" : undefined}
              >
                <Icon name={item.icon} />
                <span className="sidebar__label">{label}</span>
              </Link>
            );
          })}

          <div className="sidebar__divider" />
          <div className="sidebar__section-title">{tNav("workspaceTools")}</div>

          {toolItems.map((item) => {
            const label = tNav(item.labelKey);
            const active = isNavItemActive(item, pathname);
            return (
              <Link
                key={item.id}
                href={item.href}
                onClick={onCloseMobile}
                className={`sidebar__item ${active ? "sidebar__item--active" : ""}`}
                data-tooltip={label}
                aria-current={active ? "page" : undefined}
              >
                <Icon name={item.icon} />
                <span className="sidebar__label">{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="sidebar__footer">
          <WorkspaceSwitcher collapsed={collapsed} />

          <Link
            href="/settings"
            onClick={onCloseMobile}
            className={`sidebar__item ${settingsActive ? "sidebar__item--active" : ""}`}
            data-tooltip={tNav("settings")}
            aria-current={settingsActive ? "page" : undefined}
          >
            <Icon name="settings" />
            <span className="sidebar__label">{tNav("settings")}</span>
          </Link>

          <div className="sidebar__theme" role="group" aria-label={tNav("themeControls")}>
            <button
              type="button"
              className="sidebar__theme-btn"
              aria-pressed={theme === "light"}
              data-tooltip={tNav("lightMode")}
              aria-label={tNav("lightMode")}
              onClick={() => updatePreference("theme", "light")}
            >
              <Icon name="sun" />
              <span className="sidebar__label">{tNav("lightMode")}</span>
            </button>
            <button
              type="button"
              className="sidebar__theme-btn"
              aria-pressed={theme === "dark"}
              data-tooltip={tNav("darkMode")}
              aria-label={tNav("darkMode")}
              onClick={() => updatePreference("theme", "dark")}
            >
              <Icon name="moon" />
              <span className="sidebar__label">{tNav("darkMode")}</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
