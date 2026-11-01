---
applyTo: "app/**/*.php"
---

# `app/` — PHP 8.2 / Laravel 12 / Livewire 3

Source of truth: `app/AGENTS.md`.

## PHP version

PHP 8.2 only. Do not use typed class constants or `#[\Override]`. Run `vendor/bin/pint --dirty` after PHP edits.

## Layers

- `app/Application/Tasks/`: `TaskQuery`, `TaskFilters`, `TaskActions` only. Components orchestrate; application classes execute.
- `app/Livewire/` & `app/Livewire/Forms/`: UI orchestration. Validation/persistence in form objects (`TaskForm`), not component properties or inline actions.
- `app/Presenters/`: map models/DTOs for the UI. No presentation formatting in Livewire components.
- `app/Enums/`: backed enums for status, priority, filter, and view states. No bare string/int constants for these values.
- `app/Policies/`: enforce `TaskPolicy`; do not replace it with ad-hoc checks.

## Scoping and authorization

- Scope every task query/mutation through `$user->tasks()`, never a global `Task` builder.
- Authorize inside the action method itself, not only in `mount()`. Any `wire:` action can invoke a method independently.
- Validate Livewire input server-side. Do not rely on HTML validation alone.

## Livewire 3

- `wire:model` is deferred. Use `.live` plus debounce only when immediate server sync is required (e.g. `updatedFilters()`).
- Target events with `->to(Component::class)`, not magic strings. After a mutation, refresh every affected component through established events.
- Public properties (including `#[Modelable]` arrays) must stay serializable; keep only UI state there.
- Use Livewire 3 attributes (`#[On]`, `#[Url]`, `#[Validate]`, `#[Modelable]`) in the existing component style. Do not use legacy interop such as `@this`.
- Isolate third-party DOM (FullCalendar, Flatpickr) with `wire:ignore` and explicit events; clean up on reinit.

## Deadline semantics

Changing a task deadline must reset `deadline_notified_at` to `null` so reminders are neither missed nor duplicated. Queue/scheduler work must be safe to retry. Avoid N+1; eager-load when iterating relations.

## Verify

Run the affected Pest file, then `./vendor/bin/pest` before finalizing. See `tests/AGENTS.md`.
