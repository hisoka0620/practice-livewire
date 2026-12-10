# AGENTS.md — `resources/js/` (JavaScript: Alpine.js / FullCalendar / Vite)

Rules for JavaScript under `resources/js/`. Cross-cutting rules (language,
commits, safety) live in the root `AGENTS.md`.
UI変更の検証手順は `resources/views/AGENTS.md` の「UI検証」節に従うこと。

## Requirements

- `docs/requirements.md` §4.7 (calendar behavior) and §5 (breakpoints) are
  the source of truth for calendar UX.

## Structure & Registration

- Plain ES modules (no TypeScript, no build-time transpilation of project
  files). Styling imports (e.g. tippy.js CSS) also live here.
- Alpine components are registered in `app.js` inside a
  `document.addEventListener("livewire:init", ...)` hook so they exist
  before Livewire starts. Register new Alpine components the same way:
  `window.Alpine.data("<name>", ...)`.
- FullCalendar logic lives in `resources/js/calendar/` as small cohesive
  modules (`options.js`, `layout.js`, `date-utils.js`, `event-utils.js`,
  `loading-state.js`, `commit-hook.js`).

## Testability & Timezone

- Extract calendar date/event logic into pure functions in
  `calendar/date-utils.js` and `calendar/event-utils.js` rather than
  burying it in the Alpine component classes — they are unit-tested.
- Unit tests run with Node's built-in test runner:
  `npm run test:unit:calendar` executes
  `tests/Unit/JavaScript/calendar-*.test.js`; run it when calendar logic
  changes. Follow timezone pins in `tests/AGENTS.md`.

## Code Style

- 4-space indentation.
- Double quotes for strings.
- Semicolons and trailing commas on multi-line lists.
- Follow ESLint's recommended JavaScript rules; do not suppress a lint rule
  without a specific, documented reason.
- Named `export` per module; default `export` only for the Alpine
  component objects.

## FullCalendar Content Injection

- Callbacks that inject content (`moreLinkContent`, `eventContent`, ...) must
  return markup as an object of `{ html: ... }`. A plain string is rendered as
  **escaped text**: the tag characters appear literally and any CSS targeting
  the inner nodes never applies.
- Cover each content callback with a contract unit test in
  `tests/Unit/JavaScript/calendar-options.test.js` (object form + exact
  markup), so a regression to the string form fails
  `npm run test:unit:calendar` instead of shipping silently.

## Constraints

- Keep the CSS/JS breakpoint split in sync with
  `resources/css/calendar.css` (e.g. `MOBILE_CALENDAR_MAX_WIDTH = 639`
  matches `@media (max-width: 639px)`). Other CSS-only breakpoints are
  640–900, 1024, 1279/1280, 1440, `max-height` 799/649, the touch pointer
  query, and the 50/99/79px container queries. Shared sizes live in the
  `--calendar-*` tokens in `calendar.css`; JS owns `options.js` constants.
- Do not introduce new JS frameworks or UI libraries (root `AGENTS.md`).
- Do not read or modify FullCalendar/Alpine internals under `node_modules/`.
