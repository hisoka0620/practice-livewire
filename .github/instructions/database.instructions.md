---
applyTo: "database/**/*.php"
---

# `database/` — migrations / factories / seeders

Source of truth: `database/AGENTS.md`.

## Migrations

- New migration files only. Do not edit already-committed migrations (`users`, `cache`, `jobs`, `*_tasks_*`, `push_subscriptions`).
- One concern per file, anonymous class, `change()` or explicit `up()`/`down()`. Follow the additive tail (`add_priority_to_tasks_table`, `add_deadline_to_tasks_table`, `add_deadline_notified_at_to_tasks_table`).
- Deadline schema changes must keep `deadline_notified_at` semantics (`app/AGENTS.md`).
- Portable types for MySQL (dev/prod) and SQLite (Pest / e2e): prefer `text`, `string`, `timestamp`, `decimal`. Avoid MySQL-only column options.
- Update factories, casts, fillable fields, and tests when a model attribute changes.

## Safety

- Do not run `migrate:fresh`, `migrate:reset`, or `db:wipe` without explicit user permission.
- Never read or commit `*.sqlite` (`database.sqlite`, `e2e.sqlite`). Do not hand-edit `e2e.sqlite`; E2E uses the schema Playwright migrations create (port 8017).

## Factories and seeders

- Factory defaults use faker. Tests that need specific values override them (`->create(['title' => '...'])`). Do not bake deterministic assumptions into factory defaults.
- Add a factory state only when several tests share the same shape.
- Seeders are local-dev data only; tests must not depend on them.
