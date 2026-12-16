"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useAuth } from "@/context/AuthContext";
import { useWorkspace } from "@/context/WorkspaceContext";
import { useFormatters } from "@/i18n/useFormatters";
import { getDisplayName, getProfileCompletion } from "@/utils/profile";
import Avatar from "./Avatar";
import Button from "./Button";
import Icon from "./Icon";

// Compact quick-profile popover with close (X) button and live reflection of profile edits.
export default function ProfileQuickPopup({ onClose, onRequestSignOut }) {
  const router = useRouter();
  const tCommon = useTranslations("common");
  const tProfile = useTranslations("profile");
  const tWorkspace = useTranslations("workspace");
  const tAuth = useTranslations("auth");
  const { user } = useAuth();
  const { activeWorkspace } = useWorkspace();
  const fmt = useFormatters();

  if (!user) return null;

  const displayName = getDisplayName(user) || tProfile("title");
  const completion = getProfileCompletion(user);

  const goTo = (href) => {
    onClose();
    router.push(href);
  };

  return (
    <div className="popover popover--below-end profile-popup" role="menu">
      <div className="profile-popup__head">
        <Avatar user={user} size="lg" alt={displayName} />
        <div className="profile-popup__identity">
          <div className="profile-popup__name truncate">{displayName}</div>
          {user.jobTitle && <div className="profile-popup__meta truncate">{user.jobTitle}</div>}
          {user.email && <div className="profile-popup__meta truncate ltr-isolate">{user.email}</div>}
          <div style={{ marginTop: 4 }}>
            <span className="badge">{tWorkspace(`roles.${activeWorkspace.role}`)}</span>
          </div>
        </div>
        <Button
          variant="ghost"
          size="sm"
          iconOnly
          className="profile-popup__close"
          aria-label={tCommon("close")}
          onClick={onClose}
        >
          <Icon name="close" />
        </Button>
      </div>

      {!completion.isComplete && (
        <div className="profile-popup__completion">
          <span>{tProfile("completion", { percent: fmt.percent(completion.fraction) })}</span>
          <div className="progress">
            <div className="progress__bar" style={{ width: `${Math.round(completion.fraction * 100)}%` }} />
          </div>
        </div>
      )}

      <div className="profile-popup__menu">
        <button type="button" role="menuitem" className="menu-item" onClick={() => goTo("/profile")}>
          <Icon name="user" />
          <span>{tProfile("viewAndEdit")}</span>
        </button>
        <button type="button" role="menuitem" className="menu-item" onClick={() => goTo("/profile?edit=1")}>
          <Icon name="edit" />
          <span>{tProfile("editProfile")}</span>
        </button>
        <button type="button" role="menuitem" className="menu-item" onClick={() => goTo("/settings")}>
          <Icon name="settings" />
          <span>{tProfile("accountSettingsLink")}</span>
        </button>
        <div className="menu-separator" />
        <button
          type="button"
          role="menuitem"
          className="menu-item menu-item--danger"
          onClick={() => {
            onClose();
            onRequestSignOut();
          }}
        >
          <Icon name="logout" />
          <span>{tAuth("signOut")}</span>
        </button>
      </div>
    </div>
  );
}
