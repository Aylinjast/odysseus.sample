# Odysseus (اودیسه) — Project Overview

Bilingual (fa default / en) SaaS task and organizational management app.

- Stack: Next.js (App Router) + React, custom CSS files only (no Tailwind), next-intl.
- Backend target: Python FastAPI (all calls go through `services/`; mock data is isolated in `mocks/`).
- Languages: Persian (RTL, Vazirmatn) and English (LTR, DM Sans).
- Calendar: Jalali by default, decoupled from UI language.
- Design: crisp SaaS look, radius scale 6/8/10/12px, 1px hairline borders, green #2E8B57 / #78B65C only for primary actions and active states.

## Phases
- Phase 1: app shell, i18n, themes, workspace switcher, profile, settings, dashboard, Jalali calendar CRUD, Tasky widget.
- Phase 2: Organization -> Department -> Team -> Tasks -> Subtasks, Kanban, RBAC, uploads, discussions.
