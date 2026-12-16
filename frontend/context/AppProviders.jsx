"use client";

import { I18nProvider } from "@/i18n/I18nProvider";
import { ToastProvider } from "./ToastContext";
import { AuthProvider } from "./AuthContext";
import { PreferencesProvider } from "./PreferencesContext";
import { WorkspaceProvider } from "./WorkspaceContext";
import { TaskProvider } from "./TaskContext";

export default function AppProviders({ initialLocale, initialTheme, children }) {
  return (
    <ToastProvider>
      <AuthProvider>
        <I18nProvider initialLocale={initialLocale}>
          <PreferencesProvider initialTheme={initialTheme}>
            <WorkspaceProvider>
              <TaskProvider>{children}</TaskProvider>
            </WorkspaceProvider>
          </PreferencesProvider>
        </I18nProvider>
      </AuthProvider>
    </ToastProvider>
  );
}
