# AGENTS.md

## Project Overview & Tech Stack

Personal Todo application with calendar view & web push notifications.

- **Backend:** PHP 8.2+, Laravel 12, Livewire 3.7 (Volt), Pest 4
- **Frontend:** Flux UI 2, Tailwind CSS 4, Alpine.js 3.14, Vite 7, FullCalendar 6
- **Database/Queue:** MySQL (dev/prod), SQLite `:memory:` (Pest testing), `e2e.sqlite` (E2E testing), Database Queue

---

## Token & Context Optimization Rules

- **Do not read heavy or generated files:** Avoid reading `/vendor/`, `/node_modules/`, `/storage/`, `/public/build/`, build outputs, or SQLite database files (`*.sqlite`) to save context and tokens.
- **Targeted search only:** When searching for files, narrow down to specific layers (e.g., `app/Application/Tasks/`, `app/Livewire/`, `resources/js/`) instead of scanning the entire repository.

---

## Core Guidelines for AI Agents

1. **Language & Communication**
    - User-facing responses and explanations must be in **Japanese**.
    - Code identifiers, commit messages, code comments, and documentation must be in **English**.

2. **Design Philosophy**
    - Make minimal, focused, and surgical changes. Do not refactor unrelated code.
    - Do not introduce new architectural layers, packages, or JS frameworks unless explicitly requested.
    - Strictly scope all task operations to the authenticated user (`$user->tasks()`) and enforce `TaskPolicy`.

3. **Architecture & File Mapping**
    - **`app/Application/Tasks/`**: Business logic & query building (`TaskQuery`, `TaskFilters`, `TaskActions`). _Never put query/mutation logic directly inside Livewire components._
    - **`app/Livewire/` & `app/Livewire/Forms/`**: UI orchestration and form request validation/persistence (`TaskForm`).
    - **`app/Presenters/`**: Data mappers for UI (e.g., `TaskCalendarEventMapper`).
    - **`app/Enums/`**: Backed enums for status, priority, filter, and view states.
    - **`resources/js/`**: Alpine components registered in `app.js` during `livewire:init` and FullCalendar modules.

Detailed per-language coding rules live in nested `AGENTS.md` files — see
[Language & Coding Rules by Directory](#language--coding-rules-by-directory).

---

## Language & Coding Rules by Directory

Language-specific rules (constraints) are split into nested `AGENTS.md`
files and are injected automatically when working inside that directory:

| Directory | Rules |
| --- | --- |
| `app/` | PHP 8.2 constraint, layer responsibilities, scoping/authorization, Livewire 3 conventions, deadline semantics |
| `resources/views/` | Blade & Flux UI 2 usage, no business logic in views |
| `resources/css/` | Tailwind CSS 4 conventions, FullCalendar skin scoping, `!important` policy (avoid; report the reason to the user when forced to use it) |
| `resources/js/` | ES modules & Alpine registration, testability/timezone, code style, breakpoint sync |
| `tests/` | Pest layout, pinned test environment & timezone, E2E (port 8017 / `e2e.sqlite`) |
| `database/` | Additive migrations, MySQL/SQLite portability, factory & seeder rules |

- Nested `AGENTS.md` files load when their area is first explored in a
  session. After editing a nested file, start a new session so the updated
  text applies immediately.

---

## Commands & Workflow

### Development

- **Full Dev Stack:** `composer run dev` (starts Artisan serve, queue listener, Pail, and Vite)
- **Code Formatting:** `vendor/bin/pint --dirty` (run before finalizing changes)
- **Command Discipline:** Prefer one command per shell invocation. Chained commands (`&&`, `;`) are permission-checked segment by segment, so routine allowlisted commands prompt for approval when combined with others. Prefer dedicated tools (`read`, `grep`, `glob`) over `cat`/`grep`/`find` in the shell.

### Testing & Build

- **PHP Unit/Feature Tests:** `./vendor/bin/pest` (or `./vendor/bin/pest tests/Feature/Livewire/TaskListTest.php`)
- **Frontend Build:** `npm run build` (required check after any Blade/JS/CSS edits)
- **JavaScript/TypeScript Lint:** `npm run lint` (covers all project `*.js` and `*.ts` files, excluding dependencies and generated build output)
- **JavaScript/TypeScript Type Check:** `npm run typecheck` (checks all project-owned JavaScript and TypeScript, excluding dependencies and generated output; uses a separate Service Worker type environment)
- **JS Unit Tests (Calendar):** `npm run test:unit:calendar` (_Forces `TZ=America/Los_Angeles`_)
- **E2E Tests:** `npm run test:e2e -- tests/e2e/<spec>.spec.ts` (Playwright runs server on port 8017 using `database/e2e.sqlite`)
- **Manual Mobile QA:** After significant calendar UI changes, run and update
  `docs/mobile-manual-qa.md` — a real-device checklist covering what Playwright
  emulation cannot verify (dynamic viewport, real font metrics, real touch,
  rotation). When adding or changing calendar UI, keep that checklist in sync
  (add items for new UI, retire obsolete ones).

### Commits

- After completing each implementation unit, review the working tree diff and create commits grouped by logical change (one unit = one commit). Do not mix unrelated changes into a single commit.
- Use Conventional Commits in English (`fix`, `feat`, `docs`, `test`, `style`, `chore`). Scope the message to the change, not the file list.
- Run the required checks before committing: `./vendor/bin/pest`, `npm run build` (after Blade/JS/CSS edits), and `vendor/bin/pint --dirty`.
- Never commit `.env` files, credentials, or secret keys. Verify `git status` before staging.
- Run `npm run lint` and `npm run typecheck` after adding or changing any project-owned JavaScript or TypeScript file. Keep the lint and type-check scopes updated when adding files in new locations or runtime environments.

---

## Setup Gotchas & Important Rules

- **Flux UI Dependency:** Paid package via `composer.fluxui.dev`. Do not attempt to modify auth/installation configs manually if it fails.
- **Web Push / VAPID:** Managed via `php artisan webpush:vapid`. Never print, read, or commit `.env` or VAPID private keys.

Livewire 3 conventions and deadline semantics moved to `app/AGENTS.md`;
timezone pinning and the test database scope moved to `tests/AGENTS.md`.

---

## Safety & Prohibited Actions

- ❌ **DO NOT** run destructive commands (`migrate:fresh`, `migrate:reset`, `db:wipe`, `git reset --hard`) without explicit user permission.
- ❌ **DO NOT** commit `.env` files, credentials, or secret keys.
- ❌ **DO NOT** use PHP 8.3/8.4-only syntax (e.g., typed class constants, `#[\Override]`), as the project targets PHP 8.2+.
