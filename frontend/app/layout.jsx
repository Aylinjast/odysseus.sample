import { cookies } from "next/headers";
import { DEFAULT_LOCALE, LOCALE_COOKIE_KEY, getDirection, resolveLocale } from "@/i18n/config";
import { DEFAULT_THEME, THEMES } from "@/models/constants";
import { THEME_COOKIE_KEY } from "@/utils/storageKeys";
import AppProviders from "@/context/AppProviders";
import AppShell from "@/components/AppShell";

import "@/styles/variables.css";
import "@/styles/globals.css";
import "@/styles/layout.css";
import "@/styles/components.css";
import "@/styles/calendar.css";
import "@/styles/chat-widget.css";
import "@/styles/phase1-additions.css";
import "@/styles/organizations.css";
import "@/styles/kanban.css";
import "@/styles/phase3.css";

export const metadata = {
  title: {
    default: "اودیسه | Odysseus",
    template: "%s | اودیسه",
  },
  description:
    "پلتفرم دوزبانه مدیریت تسک، تقویم شمسی و ساختار سازمانی اودیسه — Bilingual SaaS Task & Organizational Management.",
  robots: {
    index: false,
    follow: false,
  },
  openGraph: {
    title: "اودیسه | Odysseus",
    description: "مدیریت هوشمند تسک‌ها، تقویم جلالی و سازمان شما در یک فضای یکپارچه.",
    type: "website",
    locale: "fa_IR",
    alternateLocale: ["en_US", "tr_TR"],
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#2e8b57" },
    { media: "(prefers-color-scheme: dark)", color: "#0f1720" },
  ],
};

// Root layout reads locale & theme cookies on the server so first paint already has correct lang, dir, and theme.
export default function RootLayout({ children }) {
  const cookieStore = cookies();
  const initialLocale = resolveLocale(cookieStore.get(LOCALE_COOKIE_KEY)?.value ?? DEFAULT_LOCALE);
  const rawTheme = cookieStore.get(THEME_COOKIE_KEY)?.value;
  const initialTheme = THEMES.includes(rawTheme) ? rawTheme : DEFAULT_THEME;
  const dir = getDirection(initialLocale);

  return (
    <html lang={initialLocale} dir={dir} data-theme={initialTheme}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Vazirmatn:wght@400;500;600;700&display=swap"
        />
      </head>
      <body>
        <AppProviders initialLocale={initialLocale} initialTheme={initialTheme}>
          <AppShell>{children}</AppShell>
        </AppProviders>
      </body>
    </html>
  );
}
