# AGENTS.md — `resources/css/` (Tailwind CSS 4)

Rules for stylesheets under `resources/css/`. Cross-cutting conventions and
required build checks live in the root `AGENTS.md`.
UI変更の検証手順は `resources/views/AGENTS.md` の「UI検証」節に従うこと。

## Requirements & Design

- `docs/requirements.md` §4.3 (priority/overdue colors) and §5 (320–1440px
  responsive support) define styling requirements.
- `docs/design/DESIGN.md` defines colors, typography, radius, and component
  styles.

## Structure

- `app.css` is the entry point. Keep `@import "tailwindcss";` first, followed
  by vendor/theme imports and Tailwind `@source` declarations.
- `calendar.css` styles FullCalendar, scoped under `#task-calendar`.
- `flatpickr-theme.css` styles the flatpickr date input.

## Tailwind CSS 4

- Use `@theme` for design tokens, `@layer` for theme/base additions, and
  `@custom-variant dark (&:where(.dark, .dark *))` for dark mode.
- Prefer theme tokens (such as `--color-accent` and zinc colors) over
  hard-coded colors.
- Use `@apply` sparingly for attribute-driven Flux integration hooks; do not
  use it as a substitute for utility classes in Blade.
- The important modifier in `@apply` is suffix-only (e.g. `@apply mb-0!`).
- Do not add CSS frameworks, preprocessors, or plugins.

## FullCalendar Skin

- Scope every rule under `#task-calendar` or `#calendar-container`; never
  restyle FullCalendar globally.
- Prefer FullCalendar CSS custom properties (`--fc-*`) over blind vendor
  class overrides.
- Keep breakpoints and size constants synchronized with
  `resources/js/calendar/options.js` (e.g. `MOBILE_CALENDAR_MAX_WIDTH = 639`
  matches `@media (max-width: 639px)`). The full set is 639/640 (mobile vs
  tablet), 640–900 (chip time hiding), 1024, 1279/1280, 1440, the
  `max-height: 799px/649px` cell tiers, `(hover:none) and (pointer:coarse)`,
  and the 50px/99px/79px container queries.
- Keep all mobile calendar rules in the single `@media (max-width: 639px)`
  block at the end of `calendar.css`. Layout sizes belong in the
  `--calendar-*` custom properties on `#calendar-container` and status tones
  in `--cal-status-*` on `#task-calendar`; do not reintroduce duplicate hex
  values or a second mobile block.

## `!important`

Avoid `!important` where possible. Prefer, in order:

1. Increasing selector specificity.
2. Tailwind utilities in Blade or `@theme` tokens.
3. Correct `@layer` ordering or CSS custom properties.

If `!important` is still required, add an inline comment explaining the
vendor/library style being overridden and why alternatives do not work, and
report that reason to the user. Approved exceptions are `[x-cloak]`,
FullCalendar inline `.fc-popover` positioning, and Tailwind important
modifiers that override Flux defaults (`@apply mb-0!`, `text-green-600!`).
Never use it merely to silence a cascade conflict.
