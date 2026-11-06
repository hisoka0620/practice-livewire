---
applyTo: "**/*.js,**/*.ts"
---

# `resources/js/` — Alpine.js / FullCalendar / Vite

Source of truth: `resources/js/AGENTS.md`.

## Structure and registration

- Plain ES modules (no TypeScript). Styling imports (e.g. tippy.js CSS) live here too.
- Register Alpine in `app.js` inside `document.addEventListener("livewire:init", ...)` via `window.Alpine.data("<name>", ...)`.
- FullCalendar lives in `resources/js/calendar/` as small modules: `options.js`, `layout.js`, `date-utils.js`, `event-utils.js`, `loading-state.js`, `commit-hook.js`.
- Isolate FullCalendar/Flatpickr DOM with `wire:ignore` and explicit events; clean up on reinit. Do not use `@this`.

## Testability and timezone

- Keep calendar date/event logic in pure functions in `calendar/date-utils.js` and `calendar/event-utils.js`.
- `npm run test:unit:calendar` runs `tests/Unit/JavaScript/calendar-*.test.js` with `TZ=America/Los_Angeles`. Never retarget pinned tests to a local timezone.

## Code style

ESLint enforces the recommended JavaScript/TypeScript rules and project style:
4-space indent, double quotes, semicolons, and trailing commas on multi-line
lists. Run `npm run lint` to check all project JavaScript and TypeScript files,
excluding dependencies and generated build output. Named `export` per module;
default `export` only for Alpine component objects.

Run `npm run typecheck` to type-check all project JavaScript and TypeScript
with TypeScript `checkJs`, including unit tests and the Service Worker. Add
JSDoc types where needed instead of suppressing type errors. After adding or
changing JS/TS files, run both `npm run lint` and `npm run typecheck` and keep
their scopes updated for files in new locations or runtime environments.

## FullCalendar content injection

Callbacks that inject content (`moreLinkContent`, `eventContent`, …) must return `{ html: ... }`. A plain string is escaped text. Cover each callback in `tests/Unit/JavaScript/calendar-options.test.js` (object form + exact markup).

## Constraints

- Keep `MOBILE_CALENDAR_MAX_WIDTH = 639` in sync with `resources/css/calendar.css`.
- Do not add JS frameworks or UI libraries. Do not read or edit FullCalendar/Alpine internals under `node_modules/`.

## Verify

`npm run build` after JS edits. Run `npm run test:unit:calendar` when calendar logic changed.
