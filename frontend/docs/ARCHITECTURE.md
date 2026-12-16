# Architecture

## i18n
- `i18n/config.js`: locales, direction, calendar systems, storage keys.
- `i18n/messages.js`: loads and merges `messages/fa.json`, `messages/en.json` and `*.extra.json`.
- `i18n/formatters.js`: Intl-based number/date/time/Toman helpers. The calendar system is a separate argument from the locale.
- All UI strings come from message keys. No hardcoded user-facing text.

## Styling
- Files: `styles/variables.css`, `globals.css`, `layout.css`, `components.css`, `calendar.css`, `chat-widget.css`.
- Logical properties only (`inline-start/end`, `block-start/end`). The only physical left/top usage is the draggable Tasky widget (pointer coordinates).
- Themes: `<html data-theme="light|dark">`. Language typography: `<html lang="fa|en" dir="rtl|ltr">`.
- Directional icons use `.icon--directional` (mirrors automatically in RTL).

## Layers
- `services/`: only place that talks to the API or to `mocks/`.
- `mocks/`: isolated mock adapters.
- `models/`: data schemas. `utils/`: dates, timezone, storage, permissions.
- `context/`: app-wide state providers (Toast, Auth, Preferences, Workspace, Task).
- Components import services/utils; they never contain fake data or inline CSS.
