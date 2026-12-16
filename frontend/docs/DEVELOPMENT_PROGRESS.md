# Development Progress

## Phase 1 — Core Foundation & Workspace Shell [complete]
- Project config, pure CSS token system (RTL/LTR logical properties, light/dark themes), next-intl bilingual messages (`fa`/`en`), Jalali calendar & `DateField`, Iranian Mobile OTP + Email login, collapsible sidebar, header search, profile, settings, draggable Tasky AI widget.

## Phase 2 — Organizational Hierarchy & Kanban Board [complete]
- Step 1: Normalized models (`organization.js`, extended `task.js`), FastAPI-ready services (`organizationService.js`, `uploadService.js`), mock adapters, RBAC role simulator.
- Step 2: 3-level hierarchy (`/organizations` -> `/organizations/[deptId]` -> `/organizations/[deptId]/[teamId]`), `HierarchyBreadcrumb`, `ImageUploader`, `DevRoleSwitcher`, member role management, delete cascades, close buttons & `ODY-DEMO` invite code.
- Step 3: Interactive `KanbanBoard` (HTML5 Drag & Drop, mobile scroll-snap & column selector, custom column CRUD, RBAC permissions), `TaskDetailDrawer` (editable fields, Jalali date, assignee, subtasks checklist with progress bar, team comments thread).

## Next
- Connect frontend to FastAPI + Neon PostgreSQL backend (`NEXT_PUBLIC_USE_MOCK=false`) and build Phase 3 views (`/my-tasks`, `/projects`, `/reports`, `/chats`).
