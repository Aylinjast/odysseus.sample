import { isNavItemVisible } from "./permissions";

// Single source of truth for sidebar links. labelKey values live under "navigation.*".
export const NAV_ITEMS = Object.freeze([
  { id: "dashboard", href: "/", labelKey: "dashboard", icon: "home", section: "main" },
  { id: "myTasks", href: "/my-tasks", labelKey: "myTasks", icon: "check", section: "main" },
  { id: "projects", href: "/projects", labelKey: "projects", icon: "folder", section: "main" },
  { id: "organizationalStructure", href: "/organizations", labelKey: "organizationalStructure", icon: "building", section: "main" },
  { id: "calendar", href: "/calendar", labelKey: "calendar", icon: "calendar", section: "main" },
  { id: "chats", href: "/chats", labelKey: "chats", icon: "chat", section: "main" },
  { id: "reports", href: "/reports", labelKey: "reports", icon: "chart", section: "main" },
  { id: "userManagement", href: "/users", labelKey: "userManagement", icon: "users", section: "tools" },
  { id: "myProfile", href: "/profile", labelKey: "myProfile", icon: "user", section: "tools" },
]);

export function getVisibleNavItems(context) {
  return NAV_ITEMS.filter((item) => isNavItemVisible(item.id, context));
}

export function isNavItemActive(item, pathname) {
  if (item.href === "/") return pathname === "/";
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}
