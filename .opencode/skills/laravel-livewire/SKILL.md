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

## Generic framework skills (Boost)

Generic API facts belong to the Boost skills, not here:

- Livewire components, lifecycle, directives, testing →
  `livewire-development`
- Volt single-file components → `volt-development`
- Flux components and patterns → `fluxui-development`
- Generic Laravel PHP (Eloquent, validation, queues) →
  `laravel-best-practices`
- Test design and assertions → `testing-best-practices`

Precedence for project decisions: `docs/requirements.md` and the
nearest `AGENTS.md` first, then this skill's project-specific
judgment, then Boost skills for generic facts. Boost skills defer to
existing project conventions; this skill does not restate their
generic content.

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
4. **Livewire wiring.** Follow the Livewire 3 rules in
   `app/AGENTS.md` and the Livewire Attributes section of
   `resources/views/AGENTS.md`; generic API detail lives in the
   `livewire-development` skill. Project-specific points: refresh
   every affected component through the established events, and
   isolate third-party DOM (FullCalendar, Flatpickr) with
   `wire:ignore`, cleaning it up on reinitialization.
5. **Deadline semantics.** Changing a task deadline must reset
   `deadline_notified_at` to `null`; skipping this causes missed or
   duplicate web-push reminders. Notification/queue work must stay
   retry-safe and idempotent.
6. **Schema changes are additive.** Follow `database/AGENTS.md`
   (new migration files only, one concern per migration, portable
   types). When an attribute changes, update casts/fillable, factory,
   validation, and tests together — that cross-layer checklist is
   the point here, the schema rules themselves live there.
7. **Blade/Flux.** Follow `resources/views/AGENTS.md` (Flux Free
   only, overrides in `resources/views/flux/`, no queries in Blade,
   escaping and accessibility rules) and the `fluxui-development`
   skill for generic component usage.

## Pitfalls specific to this project

(Steps 2, 3, 5, and 6 above already cover the recurring traps:
unscoped queries, `mount()`-only authorization, forgotten deadline
resets, and editing committed migrations.)

- PHP 8.3+ syntax (typed class constants, `#[\Override]`, ...). The
  target is PHP 8.2 even if the local runtime is newer; CI runs 8.4.
  (`app/AGENTS.md`.)
- Assuming factory defaults are deterministic — they are faker
  random; tests must override the values they depend on.
  (`database/AGENTS.md`, `tests/AGENTS.md`.)
- Calendar test clocks are pinned to `America/Los_Angeles`; fix code,
  never expectations, to fit a local timezone. (`tests/AGENTS.md`.)
- FullCalendar content callbacks must return `{ html: ... }` objects;
  a plain string renders as escaped literal text (contract tests in
  `tests/Unit/JavaScript/calendar-options.test.js` guard this;
  rule in `resources/js/AGENTS.md`).
- JS/CSS breakpoint constants must move together (e.g.
  `MOBILE_CALENDAR_MAX_WIDTH = 639` ↔ `@media (max-width: 639px)`;
  see `resources/css/AGENTS.md` and `resources/js/AGENTS.md`).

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
