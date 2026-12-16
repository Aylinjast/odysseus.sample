"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useAuth } from "@/context/AuthContext";
import { readStorage, writeStorage } from "@/utils/storage";
import { STORAGE_KEYS } from "@/utils/storageKeys";
import Sidebar from "./Sidebar";
import Header from "./Header";
import OnboardingProfileModal from "./OnboardingProfileModal";
import WorkspaceModals from "./WorkspaceModals";
import TaskyChatWidget from "./TaskyChatWidget";
import { ConfirmDialog } from "./Modal";

const PUBLIC_ROUTES = new Set(["/login"]);

// Persistent root shell for authenticated pages. Public routes (like /login) render without shell.
export default function AppShell({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const tCommon = useTranslations("common");
  const tAuth = useTranslations("auth");
  const { status, isAuthenticated, signOut } = useAuth();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const isPublic = PUBLIC_ROUTES.has(pathname);

  useEffect(() => {
    const stored = readStorage(STORAGE_KEYS.sidebarCollapsed, false);
    if (typeof stored === "boolean") setCollapsed(stored);
  }, []);

  useEffect(() => {
    if (status === "unauthenticated" && !isPublic) {
      router.replace("/login");
    } else if (status === "authenticated" && isPublic) {
      router.replace("/");
    }
  }, [status, isPublic, router]);

  const toggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      writeStorage(STORAGE_KEYS.sidebarCollapsed, next);
      return next;
    });
  };

  const handleConfirmSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
      setSignOutOpen(false);
      router.replace("/login");
    } finally {
      setSigningOut(false);
    }
  };

  if (isPublic) {
    return children;
  }

  if (status === "loading" || !isAuthenticated) {
    return (
      <div className="shell-loading">
        <div className="inline-stack">
          <span className="spinner" aria-hidden="true" />
          <span>{tCommon("loading")}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell" data-collapsed={collapsed ? "true" : "false"}>
      <Sidebar
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onToggleCollapse={toggleCollapse}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="app-shell__body">
        <Header
          onOpenMobileSidebar={() => setMobileOpen(true)}
          onRequestSignOut={() => setSignOutOpen(true)}
        />
        <main className="app-main">{children}</main>
      </div>

      <OnboardingProfileModal />
      <WorkspaceModals />
      <TaskyChatWidget />

      <ConfirmDialog
        open={signOutOpen}
        title={tAuth("signOutConfirmTitle")}
        message={tAuth("signOutConfirmMessage")}
        confirmLabel={tAuth("signOut")}
        danger
        loading={signingOut}
        onConfirm={handleConfirmSignOut}
        onCancel={() => setSignOutOpen(false)}
      />
    </div>
  );
}
