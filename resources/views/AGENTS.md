# AGENTS.md — `resources/views/` (Blade / Flux UI 2)

Rules for Blade and Volt templates under `resources/views/`. Cross-cutting
conventions and required build checks live in the root `AGENTS.md`.

## Requirements & Design

- `docs/requirements.md` §4 (screens and display rules) and §5 (on-screen
  text) define screen requirements.
- `docs/design/DESIGN.md` defines colors, typography, radius, and component
  styles.

## Flux UI

- Use the free edition only. Do not use Pro-only components or features.
- Prefer available Flux components (`<flux:...>`) over hand-built markup.
- Never edit files under `vendor/livewire/flux*`. Local overrides belong in
  `resources/views/flux/`.
- Livewire component templates belong in `resources/views/livewire/`.

## View Responsibilities

- Do not query models or mutate state in Blade files.
- Avoid `@php` blocks except for simple presentation helpers. Compute values
  in Livewire components, form objects, or `app/Presenters/`.
- Volt may colocate UI code and markup, but task queries, mutations,
  validation, and authorization must follow the application-layer rules in
  `app/AGENTS.md`.
  - Follow the existing class-based or functional Volt style when adding a
    component.

## Markup, Styling & Accessibility

- Use Tailwind CSS 4 utility classes. Do not add inline `style=""`
  attributes or CSS frameworks.
- Reusable styles belong in Flux components or `resources/css/`.
- Keep `data-*` attributes and Alpine `x-...` hooks consistent with
  `resources/js/`.
- Escape user-controlled values with Blade's `{{ }}` output. Render generated
  HTML only through an existing audited sanitization helper.
- Use semantic, keyboard-accessible controls with visible focus, labels, and
  accessible names for icon-only buttons. Modals must support Escape and
  restore focus.
- Keep list and calendar views responsive across supported screen sizes.

## Tailwind CSS 4 Utility Syntax

Tailwind can silently drop invalid utilities. Use canonical v4 forms:

- The important modifier is suffix-only: `px-1!`, `h-10!`, and
  `dark:text-green-400!`; variants precede the utility's trailing `!`.
- Small scale members use `shadow-xs`, `rounded-xs`, `blur-xs`,
  `backdrop-blur-xs`, and `drop-shadow-xs`.
- Use `outline-hidden` to suppress an outline while preserving box-shadow
  rings.
- Use replacements for removed utilities: `bg-black/*`, `text-black/*`,
  `shrink-*`, and `grow-*`.
- For unusual utilities, custom variants, or `@apply`, run the required
  frontend build from the root `AGENTS.md` and confirm the selector is
  emitted in the built CSS.

## Livewire Attributes

- `wire:model` is deferred by default; use `.live` and debounce only when
  immediate synchronization is required.
- Alpine may orchestrate presentation; persistence must use Livewire actions
  that authorize inside the action method (see `app/AGENTS.md`).
