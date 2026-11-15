# AGENTS.md — `resources/js/` (JavaScript: Alpine.js / FullCalendar / Vite)

Rules for JavaScript under `resources/js/`. Cross-cutting rules (language,
commits, safety) live in the root `AGENTS.md`.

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
  `npm run test:unit:calendar` executes `tests/Unit/JavaScript/calendar-*.test.js`
  with `TZ=America/Los_Angeles` forced by the npm script. Never change the
  timezone or test expectations to a local timezone (see `tests/AGENTS.md`).

## Code Style

The style is enforced by ESLint. Run `npm run lint` to lint all project
JavaScript and TypeScript files, including unit tests, Playwright E2E files,
and root configuration.

Run `npm run typecheck` to type-check all project JavaScript and TypeScript,
including this directory, tests, configuration, and the Service Worker, with
TypeScript `checkJs`. Use JSDoc types for JavaScript APIs and avoid
suppressing type errors unless there is a specific, documented reason.

Run both `npm run lint` and `npm run typecheck` after adding or changing
JavaScript or TypeScript files. Ensure files in new locations or runtime
environments are included in the corresponding configuration.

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
  matches `@media (max-width: 639px)`).
- Do not introduce new JS frameworks or UI libraries (root `AGENTS.md`).
- Do not read or modify FullCalendar/Alpine internals under `node_modules/`.

## Verify

- `npm run build` is required after any JS edit.
- Run `npm run test:unit:calendar` when calendar logic changed.
