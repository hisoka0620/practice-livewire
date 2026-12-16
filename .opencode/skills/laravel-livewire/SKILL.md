---
name: Laravel Livewire
description: Use when implementing, modifying, or reviewing Practice Livewire's project-specific task features: TaskForm, TaskActions, TaskQuery and TaskFilters, TaskPolicy authorization and user scoping ($user->tasks()), deadline_notified_at semantics, and this app's layering (Application/Tasks, Livewire orchestration, Presenters, Enums). Project-specific playbook only — for generic Livewire, Volt, or Flux UI APIs use the livewire-development, volt-development, and fluxui-development skills instead. The nearest AGENTS.md and docs/requirements.md win on conflicts.
---

# Laravel Livewire — project playbook

This skill orders work across layers for this repository. It is not a
generic Laravel/Livewire tutorial: do not restate framework basics here.
Invariants live in the nearest `AGENTS.md`; this file adds the
cross-layer workflow and the mistakes this codebase punishes.

## Read first

- `docs/requirements.md`: §3 task fields/business rules, §6 internal
  interfaces (Livewire actions, events, security/errors), §7
  authentication and authorization, §8 acceptance criteria.
- Nearest `AGENTS.md` for the touched area (`app/`, `database/`,
  `resources/views/`, `resources/css/`, `resources/js/`, `tests/`).
  `resources/views/AGENTS.md` also owns the UI verification procedure.
- When a framework API is uncertain, verify it (Laravel Boost doc
  search, vendor signatures via search, `php artisan route:list`)
  instead of guessing methods, props, or config keys.

## Workflow

1. **Find the layer before writing code.** Query/filter/mutation logic
   belongs in `app/Application/Tasks/` (`TaskQuery`, `TaskFilters`,
   `TaskActions`). Livewire components are UI orchestration only;
   validation and persistence belong in `app/Livewire/Forms/`
   (`TaskForm`); presentation mapping in `app/Presenters/`; finite
   states in `app/Enums/`; authorization in `TaskPolicy`.
2. **Scope everything to the user.** All task reads/mutations go through
   `$user->tasks()`; never a global `Task` builder. Client-supplied task
   IDs and `user_id` values are untrusted.
3. **Authorize inside each action method**, not only in `mount()` —
   any component method can be invoked independently from the client.
   Validate all Livewire input server-side. Eager-load relationships
   when iterating to avoid N+1 queries.
4. **Livewire wiring.** `wire:model` is deferred by default; `.live`
   plus debounce only when immediate server sync is truly required.
   Target events with `->to(Component::class)`, never magic strings or
   legacy `@this`. After mutations, refresh every affected component
   through the established events. Keep public properties serializable
   UI state only. Isolate third-party DOM (FullCalendar, Flatpickr)
   with `wire:ignore` and clean up on reinitialization.
5. **Deadline semantics.** Changing a task deadline must reset
   `deadline_notified_at` to `null`; skipping this causes missed or
   duplicate web-push reminders. Notification/queue work must stay
   retry-safe and idempotent.
6. **Schema changes are additive.** New migration files only; never
   edit committed migrations. One concern per migration, portable
   column types across MySQL (dev/prod) and SQLite (tests/E2E). When
   an attribute changes, update casts/fillable, factory, validation,
   and tests together.
7. **Blade/Flux.** Free Flux edition only; prefer `<flux:...>`
   components; never edit `vendor/livewire/flux*` (overrides live in
   `resources/views/flux/`). No model queries or mutations in Blade;
   `@php` only for simple presentation helpers. Escape user values
   with `{{ }}`; keep semantic, keyboard-accessible controls with
   visible focus and accessible names.

## Pitfalls specific to this project

- Authorization checked only in `mount()` (see step 3).
- Deadline edits that forget the `deadline_notified_at` reset.
- Editing an already-committed migration instead of adding a tail one.
- PHP 8.3+ syntax (typed class constants, `#[\Override]`, ...). The
  target is PHP 8.2 even if the local runtime is newer; CI runs 8.4.
- Assuming factory defaults are deterministic — they are faker
  random; tests must override the values they depend on.
- Calendar test clocks are pinned to `America/Los_Angeles`; fix code,
  never expectations, to fit a local timezone.
- FullCalendar content callbacks must return `{ html: ... }` objects;
  a plain string renders as escaped literal text (contract tests in
  `tests/Unit/JavaScript/calendar-options.test.js` guard this).
- JS/CSS breakpoint constants must move together (e.g.
  `MOBILE_CALENDAR_MAX_WIDTH = 639` ↔ `@media (max-width: 639px)`).

## Verification route

- Run the affected Pest file first, then `composer analyse` after PHP,
  factory, or seeder changes (no baselines or broad `ignoreErrors`).
- `npm run build` after Blade/JS/CSS changes; calendar logic changes
  also run `npm run test:unit:calendar`.
- UI settled: isolated `/ui-check` review; behavior contracts:
  `npm run test:e2e` is the authority (Playwright MCP only via
  `/e2e-probe` on failure).
- Full gate before committing: `composer verify` (see root
  `AGENTS.md`). If a test fails because of your change, fix the
  change — never weaken or delete assertions.

## Out of scope

Generic framework explanations, new architectural layers, new JS/CSS
frameworks, and Flux Pro components. For those, stop and discuss
instead of improvising.
