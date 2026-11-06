# AGENTS.md — `resources/views/` (Blade / Flux UI 2)

Rules for Blade templates under `resources/views/`. Cross-cutting rules
(language, commits, safety) live in the root `AGENTS.md`.

## Flux UI 2

- Prefer Flux components (`<flux:...>`) over hand-built markup.
- Never edit files under `vendor/livewire/flux*`. Local overrides live in
  `resources/views/flux/` only.
- `resources/views/livewire/` holds Livewire component templates.

## No Business Logic in Views

- Do not query models or mutate state inside Blade files.
- Avoid `@php` blocks for anything beyond simple presentation helpers.
  Compute values in Livewire components, form objects, or `app/Presenters/`
  mappers (see `app/AGENTS.md`).

## Markup & Styling

- Tailwind CSS 4 is utility-first: style via class names in markup.
  No inline `style=""` attributes and no new CSS frameworks.
- Reusable styling goes into Flux components or `resources/css/`
  (see `resources/css/AGENTS.md`).
- Keep `data-*` attributes and Alpine `x-...` hooks consistent with the JS
  components in `resources/js/` (see `resources/js/AGENTS.md`).

## Tailwind CSS 4 Utility Syntax

Tailwind 4.1 compiles without a build error and silently drops classes it
cannot resolve — an invalid v3-era class is invisible until the styled
element breaks. When writing or renaming classes, follow the v4 canonical
forms below.

- **Important modifier is suffix-only**: `px-1!`, `h-10!` and
  `sm:has-[#task-calendar]:px-4!` (variants first, `!` last). The v3 leading
  form (`!px-1`) must not be used, and `!variant:utility` ordering such as
  `!dark:text-green-400` compiles to nothing — the correct form is
  `dark:text-green-400!`.
- **Renamed scale members** (v4 upgrade guide): the v3 "small" sizes are
  `shadow-xs` / `rounded-xs` / `blur-xs` / `backdrop-blur-xs` /
  `drop-shadow-xs` — not the v3 `*-sm` meaning. Bare v3 names (`shadow`,
  `blur`, `rounded`) still compile as deprecated aliases; prefer the
  canonical v4 names in new code.
- **To suppress an outline while keeping box-shadow rings**, use
  `outline-hidden` (the old `outline-none` intent); `outline-none` now
  simply sets `outline-style: none`.
- **Removed in v4**: `bg-opacity-*` / `text-opacity-*` (use
  `text-red-500/30`), `flex-shrink-*` / `flex-grow-*` (use `shrink-*` /
  `grow-*`).
- **Verify before leaning on a new utility:** run `npm run build` and, for
  anything unusual (custom variants, `@apply`, arbitrary values), confirm
  the escaped selector is present in `public/build/assets/app-*.css` —
  e.g. `h-10!` must appear as `.h-10\!` in the built CSS.

## Livewire Attributes

- `wire:model` is deferred by default; add `.live` (+ debounce) only when
  immediate server sync is required.
- Alpine `@click` / `x-data` may orchestrate UI presentation, but persistence
  goes through Livewire actions — which must authorize inside the action
  method (see `app/AGENTS.md`).

## Verify

- `npm run build` is required after any Blade edit.
