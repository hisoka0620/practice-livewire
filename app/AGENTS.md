# AGENTS.md — `app/` (PHP / Laravel 12 / Livewire 3)

Rules for PHP code under `app/`. Cross-cutting language, commit, and safety
rules live in the root `AGENTS.md`.

## Requirements

- `docs/requirements.md` is authoritative for task fields and business rules
  (§3) and authorization (§5).

## PHP

- Follow existing conventions and sibling patterns.
- Use PHP 8.2 syntax only. Do not use typed class constants or `#[\Override]`.
- Use curly braces for control structures, explicit return types, and
  appropriate parameter types.
- Use constructor property promotion when a constructor is needed; do not add
  empty constructors.

## Layers & Responsibilities

- **`app/Application/Tasks/`**: Business logic and query building only
  (`TaskQuery`, `TaskFilters`, `TaskActions`). Keep query and mutation logic
  out of Livewire components.
- **`app/Livewire/` and `app/Livewire/Forms/`**: UI orchestration. Form
  validation and persistence belong in form objects (e.g. `TaskForm`).
- **`app/Presenters/`**: Map models/DTOs for the UI; do not put presentation
  formatting in Livewire components.
- **`app/Enums/`**: Use backed enums for status, priority, filter, and view
  states instead of bare string/integer constants.
- **`app/Policies/`**: Enforce authorization through `TaskPolicy`, not
  hand-written conditions.

## Scoping & Authorization

- Scope task queries and mutations through the authenticated user's
  `$user->tasks()` relationship; never use a global `Task` builder.
- Authorize inside each action method, not only in `mount()`. Any Livewire
  action can invoke a component method independently.
- Validate all client-provided Livewire input server-side.
- Avoid N+1 queries; eager-load relationships when iterating over them.

## Livewire 3

- `wire:model` is deferred by default. Use `.live` and debounce only when
  immediate server synchronization is required (e.g. `updatedFilters()`).
- Target events with `->to(Component::class)`, not magic strings.
- After mutations, refresh every affected component through established
  events.
- Use Livewire 3 attributes (`#[On]`, `#[Url]`, `#[Validate]`,
  `#[Modelable]`) in the existing component style. Do not use legacy interop
  such as `@this`.
- Keep public properties serializable and limited to UI state.
- Isolate third-party DOM (FullCalendar, Flatpickr) with `wire:ignore` and
  explicit events; clean it up on reinitialization.

## Deadline Semantics

- Changing a task deadline must reset `deadline_notified_at` to `null` so
  reminders are neither missed nor duplicated. Queue and scheduler work must
  be safe to retry.

## Verify

- Run the affected Pest file first. The root `AGENTS.md` defines the required
  full-suite check before committing.
- Run `composer analyse` (Larastan, level 5, `app/`) after PHP changes. Fix
  findings with explicit types or PHPDoc; do not add a baseline or broad
  `ignoreErrors`.
