---
applyTo: "resources/views/**/*.php,resources/views/**/*.blade.php"
---

# `resources/views/` — Blade / Flux UI 2

Source of truth: `resources/views/AGENTS.md`.

## Flux UI 2

- Prefer Flux components (`<flux:...>`) over hand-built markup.
- Never edit `vendor/livewire/flux*`. Local overrides live in `resources/views/flux/` only.
- Livewire templates live in `resources/views/livewire/`.

## No business logic in views

- Do not query models or mutate state in Blade.
- Avoid `@php` except simple presentation helpers. Compute values in Livewire, form objects, or `app/Presenters/`.
- Escape user values with `{{ }}`. If rendering generated HTML, keep sanitization in one audited helper.

## Markup, styling, accessibility

- Tailwind 4 utility classes in markup. No inline `style=""`, no new CSS frameworks.
- Reusable styling belongs in Flux components or `resources/css/`.
- Keep `data-*` and Alpine `x-...` hooks consistent with `resources/js/`.
- Keyboard-accessible controls: semantic elements, visible focus, labels, accessible names for icon-only buttons. Modals must support Escape and restore focus.
- Keep list and calendar views responsive.

## Livewire attributes

- `wire:model` is deferred; add `.live` (+ debounce) only when immediate server sync is required.
- Alpine may orchestrate presentation; persistence goes through Livewire actions that authorize inside the action method.

## Verify

`npm run build` after any Blade edit.
