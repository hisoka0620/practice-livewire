# Copilot instructions for Practice Livewire

Repository-wide rules. Path-specific rules live in `.github/instructions/*.instructions.md` and mirror nested `AGENTS.md` files. Treat those `AGENTS.md` files as the source of truth if the two ever diverge.

## Project overview

Personal Todo app with calendar view and web-push deadline reminders.

- **Backend:** PHP 8.2+, Laravel 12, Livewire 3.7 (Volt), Pest 4
- **Frontend:** Flux UI 2, Tailwind CSS 4, Alpine.js 3.14, Vite 7, FullCalendar 6
- **Database/Queue:** MySQL (dev/prod), SQLite `:memory:` (Pest), `database/e2e.sqlite` (E2E), Database Queue

Prefer small, focused changes that follow nearby code. Do not introduce a new architectural layer, package, or JavaScript framework unless explicitly requested. Preserve existing public behavior and URL query parameters unless a change is requested.

## Language

- User-facing replies and explanations: **Japanese**.
- Identifiers, comments, commit messages, and documentation: **English**.
- User-facing UI copy: follow the language already used in the relevant view (currently mostly Japanese).

## Architecture (do not invert)

| Path | Responsibility |
| --- | --- |
| `app/Models` | Eloquent persistence, casts, relationships, reusable query scopes |
| `app/Application/Tasks/` | Business logic and query building (`TaskQuery`, `TaskFilters`, `TaskActions`). Never put query/mutation logic in Livewire components |
| `app/Livewire/` & `app/Livewire/Forms/` | UI orchestration; create/update validation and persistence in form objects (`TaskForm`) |
| `app/Presenters/` | Data mappers for the UI (e.g. `TaskCalendarEventMapper`) |
| `app/Enums/` | Backed enums for status, priority, filter, and view states |
| `app/Policies/` | Authorization (`TaskPolicy`) |
| `resources/views/` | Blade / Flux markup only |
| `resources/js/` | Alpine components (registered in `app.js` on `livewire:init`) and FullCalendar modules |
| `resources/css/` | Tailwind 4 entry + FullCalendar/flatpickr skins |

Always scope task operations through the authenticated user (`$user->tasks()`) and enforce `TaskPolicy`. Never trust a client-supplied `user_id`; never make `user_id` mass assignable.

## Context

- Do not read `vendor/`, `node_modules/`, `storage/`, `public/build/`, build outputs, or `*.sqlite`.
- Search the relevant layer instead of the whole repository.
- Check nearby code, tests, routes, migrations, and `composer.json`/`package.json` before proposing an API or behavior.
- Do not edit generated files or lockfiles unless a dependency change requires it. Format PHP with Laravel Pint (`vendor/bin/pint --dirty`).

## Commands

- Dev stack: `composer run dev`
- PHP tests: `./vendor/bin/pest` (narrowest relevant file first)
- Calendar JS unit tests: `npm run test:unit:calendar` (forces `TZ=America/Los_Angeles`)
- E2E: `npm run test:e2e -- tests/e2e/<spec>.spec.ts` (Playwright on port **8017**, `database/e2e.sqlite`)
- Frontend: `npm run build` after any Blade/JS/CSS edit
- After significant calendar UI changes, update `docs/mobile-manual-qa.md`

Required before finalizing: `./vendor/bin/pest`, `vendor/bin/pint --dirty`, and `npm run build` when Blade/JS/CSS changed.

## Commits

- After completing each implementation unit, review the working tree diff and create a commit for that logical change. Keep unrelated changes in separate commits.
- Use Conventional Commits in English (`fix`, `feat`, `docs`, `test`, `style`, `chore`) and scope the message to the change, not the file list.
- Before committing, run the required checks: `./vendor/bin/pest`, `vendor/bin/pint --dirty`, and `npm run build` after Blade/JS/CSS edits.
- Review `git status` before staging. Never commit `.env` files, credentials, or secret keys.

## Setup gotchas

- **Flux UI** is a paid package via `composer.fluxui.dev`. Do not hand-edit auth/installation configs if install fails.
- **Web Push / VAPID:** `php artisan webpush:vapid`. Never print, read, or commit `.env` or VAPID private keys.
- Read config through `config()`, not `env()`, in application code. Preserve CSRF and authenticated route middleware. Treat push subscriptions and search text as untrusted.

## Safety

- Do not run `migrate:fresh`, `migrate:reset`, `db:wipe`, or `git reset --hard` without explicit user permission.
- Do not commit `.env`, credentials, or secret keys.
- PHP 8.2 syntax only. No PHP 8.3/8.4-only features (typed class constants, `#[\Override]`).
- Do not weaken authorization, validation, queue retry safety, or tests to simplify an implementation.
