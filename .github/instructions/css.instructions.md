---
applyTo: "resources/css/**/*.css"
---

# `resources/css/` — Tailwind CSS 4

Source of truth: `resources/css/AGENTS.md`.

## Structure

- `app.css`: `@import "tailwindcss";` first, then vendor/theme imports (`flux.css`, `calendar.css`, `flatpickr-theme.css`) and `@source`.
- `calendar.css`: FullCalendar skin, scoped under `#task-calendar`.
- `flatpickr-theme.css`: date-input theme.

## Tailwind 4

- Use `@theme` tokens, `@layer`, and `@custom-variant dark (&:where(.dark, .dark *))`.
- Prefer theme tokens (`--color-accent`, zinc) over hard-coded colors.
- Use `@apply` sparingly for Flux hooks like `[data-flux-field]`, not as a substitute for Blade utilities.
- Do not add CSS frameworks, preprocessors, or plugins.

## FullCalendar skin

- Scope every rule under `#task-calendar` or `#calendar-container`. Never restyle FullCalendar globally.
- Prefer `--fc-*` custom properties over blind vendor-class overrides.
- Keep breakpoints in sync with `resources/js/calendar/options.js` (`MOBILE_CALENDAR_MAX_WIDTH = 639` matches `@media (max-width: 639px)`).

## `!important`

Avoid it. Raise specificity, use utilities/`@theme`, or `--fc-*` first.

If you still need it (including Tailwind `!mb-0`), report the vendor style being overridden in the reply **and** add an inline comment at that line.

Pre-approved (no re-justification): `[x-cloak]`, FullCalendar inline `.fc-popover` position, Tailwind important modifiers that override Flux defaults (`@apply !mb-0`, `!text-green-600`).

Never use `!important` only to silence a cascade fight.

## Verify

`npm run build` after any CSS edit.
