"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useAuth } from "@/context/AuthContext";
import { useTasks } from "@/context/TaskContext";
import { useAppLocale } from "@/i18n/I18nProvider";
import * as notificationService from "@/services/notificationService";
import { useClickOutside } from "@/hooks/useClickOutside";
import { useFormatters } from "@/i18n/useFormatters";
import Avatar from "./Avatar";
import Button from "./Button";
import Icon from "./Icon";
import ProfileQuickPopup from "./ProfileQuickPopup";

// Top application header: global search with clear (X), notifications popover with close (X), and profile menu.
export default function Header({ onOpenMobileSidebar, onRequestSignOut }) {
  const router = useRouter();
  const tHeader = useTranslations("header");
  const tNotif = useTranslations("notifications");
  const tCommon = useTranslations("common");
  const { locale } = useAppLocale();
  const { user } = useAuth();
  const { tasks } = useTasks();
  const fmt = useFormatters();

  const [query, setQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);

  const searchInputRef = useRef(null);
  const searchBoxRef = useRef(null);
  const notifRef = useRef(null);
  const profileRef = useRef(null);

  useClickOutside(searchBoxRef, () => setSearchFocused(false), searchFocused);
  useClickOutside(notifRef, () => setNotifOpen(false), notifOpen);
  useClickOutside(profileRef, () => setProfileOpen(false), profileOpen);

  useEffect(() => {
    const onKeyDown = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!user) return undefined;
    let cancelled = false;
    notificationService
      .listNotifications()
      .then((list) => {
        if (!cancelled) setNotifications(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user]);

  const unreadCount = notifications.filter((item) => !item.read).length;

  const searchResults = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase(locale);
    if (!needle) return [];
    return tasks
      .filter(
        (task) =>
          task.title.toLocaleLowerCase(locale).includes(needle) ||
          (task.description || "").toLocaleLowerCase(locale).includes(needle)
      )
      .slice(0, 6);
  }, [query, tasks, locale]);

  // Marks all loaded notifications as read.
  const handleMarkAllRead = async () => {
    await notificationService.markAllNotificationsRead();
    setNotifications((list) => list.map((item) => ({ ...item, read: true })));
  };

  return (
    <header className="app-header">
      <Button
        variant="ghost"
        size="sm"
        iconOnly
        className="app-header__menu-button"
        onClick={onOpenMobileSidebar}
        aria-label={tHeader("openSidebar")}
      >
        <Icon name="menu" />
      </Button>

      <div className="app-header__search" ref={searchBoxRef}>
        <span className="app-header__search-icon">
          <Icon name="search" />
        </span>
        <input
          ref={searchInputRef}
          type="text"
          className="app-header__search-input"
          placeholder={tHeader("searchPlaceholder")}
          value={query}
          onFocus={() => setSearchFocused(true)}
          onChange={(e) => setQuery(e.target.value)}
          aria-label={tHeader("searchPlaceholder")}
        />
        {query && (
          <button
            type="button"
            className="app-header__search-clear"
            aria-label={tCommon("close")}
            onClick={() => {
              setQuery("");
              searchInputRef.current?.focus();
            }}
          >
            <Icon name="close" />
          </button>
        )}
        <span className="app-header__search-hint" aria-hidden="true">
          {tHeader("searchShortcut")}
        </span>

        {searchFocused && query.trim() && (
          <div className="popover search-popover" role="listbox">
            {searchResults.length === 0 ? (
              <div className="menu-item text-muted">{tCommon("noResults")}</div>
            ) : (
              searchResults.map((task) => (
                <button
                  key={task.id}
                  type="button"
                  className="menu-item"
                  onClick={() => {
                    setSearchFocused(false);
                    setQuery("");
                    router.push("/calendar");
                  }}
                >
                  <Icon name="check" />
                  <span className="truncate">{task.title}</span>
                  {task.dueDate && (
                    <span className="menu-item__meta">{fmt.dateKey(task.dueDate)}</span>
                  )}
                </button>
              ))
            )}
          </div>
        )}
      </div>

      <div className="app-header__actions">
        <div className="app-header__anchor" ref={notifRef}>
          <Button
            variant="ghost"
            iconOnly
            aria-label={tHeader("notifications")}
            aria-expanded={notifOpen}
            onClick={() => {
              setNotifOpen((prev) => !prev);
              setProfileOpen(false);
            }}
          >
            <Icon name="bell" />
            {unreadCount > 0 && <span className="notification-dot" />}
          </Button>

          {notifOpen && (
            <div className="popover popover--below-end popover--notifications">
              <div className="popover__header">
                <span>{tNotif("title")}</span>
                <div className="inline-stack">
                  {unreadCount > 0 && (
                    <button type="button" className="auth-link" onClick={handleMarkAllRead}>
                      {tNotif("markAllRead")}
                    </button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    iconOnly
                    aria-label={tCommon("close")}
                    onClick={() => setNotifOpen(false)}
                  >
                    <Icon name="close" />
                  </Button>
                </div>
              </div>
              <div className="menu-separator" />
              {notifications.length === 0 ? (
                <div className="empty-state" style={{ padding: "24px 16px" }}>
                  <span className="text-muted">{tNotif("empty")}</span>
                </div>
              ) : (
                notifications.map((item) => (
                  <div key={item.id} className="notification-item">
                    <strong>{item.title}</strong>
                    {item.body && <span className="text-secondary">{item.body}</span>}
                    <span className="notification-item__time">{fmt.relative(item.createdAt)}</span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        <div className="app-header__anchor" ref={profileRef}>
          <Button
            variant="ghost"
            iconOnly
            aria-label={tHeader("userMenu")}
            aria-expanded={profileOpen}
            onClick={() => {
              setProfileOpen((prev) => !prev);
              setNotifOpen(false);
            }}
          >
            <Avatar user={user} />
          </Button>

          {profileOpen && (
            <ProfileQuickPopup
              onClose={() => setProfileOpen(false)}
              onRequestSignOut={onRequestSignOut}
            />
          )}
        </div>
      </div>
    </header>
  );
}
