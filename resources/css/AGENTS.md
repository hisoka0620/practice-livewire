# AGENTS.md — `resources/css/` (CSS / Tailwind CSS 4)

Rules for stylesheets under `resources/css/`. Cross-cutting rules (language,
commits, safety) live in the root `AGENTS.md`.

## Requirements

- `docs/requirements.md` §4.3 (priority/overdue colors) and §5 (320–1440px
  responsive support) are the source of truth for styling constraints.
- `docs/design/DESIGN.md` is the source of truth for colors, typography,
  radius, and component styles (see root `AGENTS.md`, Design References).

## Structure

- `app.css` — entry point. Keeps the `@import "tailwindcss";` directive
  first, followed by vendor/theme imports
  (`../../vendor/livewire/flux/dist/flux.css`, `./calendar.css`,
  `./flatpickr-theme.css`) and `@source` declarations scanned by Tailwind.
- `calendar.css` — FullCalendar skin, scoped under `#task-calendar`.
- `flatpickr-theme.css` — flatpickr date-input theme.

## Tailwind CSS 4 Conventions

- Use Tailwind 4 syntax: `@theme` for design tokens (fonts, custom colors
  such as `--color-accent`), `@layer` blocks for theme/base additions, and
  `@custom-variant dark (&:where(.dark, .dark *))` for dark-mode variants.
- Prefer theme tokens (`--color-accent`, zinc scale) over hard-coded color
  values in new rules.
- Use `@apply` sparingly, for attribute-driven Flux integration hooks like
  `[data-flux-field]` — not as a replacement for utility classes in Blade.
- The important modifier in `@apply` is suffix-only (`@apply mb-0!`); see
  the `!important` section below for the full policy.
- Do not add new CSS frameworks, preprocessors, or plugins.

## FullCalendar Skin (`calendar.css`)

- Scope every rule under `#task-calendar` (or `#calendar-container`); never
  restyle FullCalendar globally.
- Control FullCalendar through its CSS custom properties (`--fc-header-height`,
  `--fc-today-bg-color`, ...) instead of blind property overrides on
  vendor class names where possible.
- Breakpoint / size constants must stay in sync with
  `resources/js/calendar/options.js` (e.g. `MOBILE_CALENDAR_MAX_WIDTH = 639`
  matches `@media (max-width: 639px)`). When changing a breakpoint on either
  side, update the counterpart.

## `!important`

**Avoid `!important` whenever possible.** Before adding it, try these in
order:

1. Raise selector specificity (e.g. scope under `#task-calendar` or a
   `[data-*]` attribute) instead of adding `!important`.
2. Use Tailwind utilities in the Blade template, or the `@theme` tokens,
   rather than a new CSS override rule.
3. Check whether `@layer` ordering or a CSS custom property (`--fc-*`,
   `--color-accent`) already lets you win the cascade cleanly.

**If you still need `!important` (including Tailwind's important modifier
`mb-0!`), you must do both:**

- Report the concrete reason to the user in your final response — which
  vendor/library style you are overriding and why no alternative works.
- Add an inline `/* ... */` comment at that line explaining the reason
  (same convention as the `#task-calendar .fc-popover` rules).

**Pre-approved patterns (no need to re-justify):**

- `[x-cloak] { display: none !important; }` — required by Alpine.js.
- Overriding FullCalendar inline styles (`position` / `top` / `left` on
  `.fc-popover`) — FullCalendar writes these as inline styles, so only
  `!important` can beat them.
- Tailwind important modifier to override Flux component defaults
  (`@apply mb-0! leading-tight!`, `text-green-600!`) — verified to emit
  `!important` in the built CSS under Tailwind 4.1.12. Use the v4 suffixed
  form; the v3 leading form (`@apply !mb-0`) only still compiles as
  deprecated compat and must not be added in new code.

**Never** use `!important` merely to silence a conflict without
investigating why the styles collide — fix the root cause instead.

---

# Laravel Boost Guidelines (redistributed from root, v1.8.5)

The sections below were moved verbatim out of the root `<laravel-boost-guidelines>`
block so they are only loaded when this directory is touched. On conflicts,
**Boost rules take precedence** over the project rules above (per user decision).
After `php artisan boost:update`, re-distribute regenerated sections from the
root block into the matching nested `AGENTS.md` files.

=== tailwindcss/core rules ===

## Tailwind Core

- Use Tailwind CSS classes to style HTML, check and use existing tailwind conventions within the project before writing your own.
- Offer to extract repeated patterns into components that match the project's conventions (i.e. Blade, JSX, Vue, etc..)
- Think through class placement, order, priority, and defaults - remove redundant classes, add classes to parent or child carefully to limit repetition, group elements logically
- You can use the `search-docs` tool to get exact examples from the official documentation when needed.

### Spacing
- When listing items, use gap utilities for spacing, don't use margins.

    <code-snippet name="Valid Flex Gap Spacing Example" lang="html">
        <div class="flex gap-8">
            <div>Superior</div>
            <div>Michigan</div>
            <div>Erie</div>
        </div>
    </code-snippet>


### Dark Mode
- If existing pages and components support dark mode, new pages and components must support dark mode in a similar way, typically using `dark:`.


=== tailwindcss/v4 rules ===

## Tailwind 4

- Always use Tailwind CSS v4 - do not use the deprecated utilities.
- `corePlugins` is not supported in Tailwind v4.
- In Tailwind v4, configuration is CSS-first using the `@theme` directive — no separate `tailwind.config.js` file is needed.
<code-snippet name="Extending Theme in CSS" lang="css">
@theme {
  --color-brand: oklch(0.72 0.11 178);
}
</code-snippet>

- In Tailwind v4, you import Tailwind using a regular CSS `@import` statement, not using the `@tailwind` directives used in v3:

<code-snippet name="Tailwind v4 Import Tailwind Diff" lang="diff">
   - @tailwind base;
   - @tailwind components;
   - @tailwind utilities;
   + @import "tailwindcss";
</code-snippet>


### Replaced Utilities
- Tailwind v4 removed deprecated utilities. Do not use the deprecated option - use the replacement.
- Opacity values are still numeric.

| Deprecated |	Replacement |
|------------+--------------|
| bg-opacity-* | bg-black/* |
| text-opacity-* | text-black/* |
| border-opacity-* | border-black/* |
| divide-opacity-* | divide-black/* |
| ring-opacity-* | ring-black/* |
| placeholder-opacity-* | placeholder-black/* |
| flex-shrink-* | shrink-* |
| flex-grow-* | grow-* |
| overflow-ellipsis | text-ellipsis |
| decoration-slice | box-decoration-slice |
| decoration-clone | box-decoration-clone |

## Verify

- `npm run build` is required after any CSS edit.
