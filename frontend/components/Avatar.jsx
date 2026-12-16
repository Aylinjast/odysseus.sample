"use client";

import { getDisplayName, getInitials } from "@/utils/profile";
import Icon from "./Icon";

// Displays user avatar image or crisp initials fallback.
export default function Avatar({ user, size = "md", alt }) {
  const name = getDisplayName(user);
  const initials = getInitials(name || user?.email || "");
  const sizeClass = size === "md" ? "" : `avatar--${size}`;

  return (
    <span className={`avatar ${sizeClass}`.trim()} aria-hidden={alt ? undefined : true}>
      {user?.avatarUrl ? (
        <img src={user.avatarUrl} alt={alt || name} />
      ) : initials ? (
        initials
      ) : (
        <Icon name="user" />
      )}
    </span>
  );
}
