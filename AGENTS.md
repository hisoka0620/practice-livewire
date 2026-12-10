# AGENTS.md

## Project Overview

Personal Todo application with calendar view and web-push notifications.

- **Backend:** PHP 8.2+, Laravel 12, Livewire 3.7 (Volt), Pest 4
- **Frontend:** Flux UI 2, Tailwind CSS 4, Alpine.js 3.14, Vite 7, FullCalendar 6
- **Database/Queue:** MySQL (dev/prod), SQLite `:memory:` (Pest), `database/e2e.sqlite` (E2E), database queue

## Instruction Precedence

- `docs/requirements.md` is authoritative for product behavior and acceptance criteria.
- This file defines repository-wide conventions. The nearest directory `AGENTS.md` defines its area-specific rules.
- When generic framework or tool guidance conflicts with project requirements, architecture, safety, or workflows, follow the project rules. Use framework documentation to verify APIs, not to override project conventions.

## Design References

- `docs/design/DESIGN.md` is the source of truth for colors, typography, radius, and component styles.
- `docs/design/screenshot/*.png` are layout, structure, and proportion references only. Follow `DESIGN.md` when visual styling differs.
- Read only design files relevant to the screen. Do not read `docs/design/stitch/*.html` unless asked.
- Recreate designs using Flux UI and the project Tailwind setup; never copy Stitch HTML or its Tailwind configuration.
- After implementing a screen, compare it with its reference in a live browser using the `chrome-devtools-cli` skill; follow the "UI検証" section in `resources/views/AGENTS.md`.

### Stitch MCP

- Stitch MCP is disconnected by default; connect it with `/mcps` only when inspecting screens.
- Use Stitch only to inspect existing screens (read-only).
- Enumerate screens first and present titles only. Do not download screens until the user identifies the target.
- Save requested screenshots in the session temporary directory, never in the repository. Do not echo `htmlCode`, `designTheme`, or raw tool JSON.

## Repository-Wide Rules

- User-facing replies are Japanese. Identifiers, comments, commit messages, and documentation are English.
- Make minimal, focused changes. Do not add architectural layers, dependencies, or JavaScript frameworks unless requested.
- Do not read generated/heavy content under `vendor/`, `node_modules/`, `storage/`, `public/build/`, or SQLite files (`*.sqlite`).
- Search only relevant project layers. Follow the design-document scope above.
- Task authorization and user scoping are defined in `app/AGENTS.md`.
- Detailed language rules live in the nearest `AGENTS.md`:

| Area | Scope |
| --- | --- |
| `app/` | PHP 8.2, application layers, Livewire, authorization, deadlines |
| `database/` | Additive migrations, portable schema, factories, seeders |
| `resources/views/` | Blade, Volt, Flux UI, markup |
| `resources/css/` | Tailwind CSS, FullCalendar skin |
| `resources/js/` | Alpine, FullCalendar, JavaScript conventions |
| `tests/` | Pest, pinned environment, Playwright E2E |

## Commands & Workflow

- Dev stack: `composer run dev`
- Unified verification: `composer verify` (all checks, build before Pest), `composer verify:php` (Pint check-only, PHPStan, Pest), `composer verify:js` (ESLint, typecheck, build, calendar unit tests). Run the applicable command and fix failures you introduced before reporting completion or committing. On a fresh clone without built assets, run `composer verify` (or `verify:js` first) so Pest has a Vite manifest.
- Git hooks: `composer install` enables the tracked `.githooks/` pre-commit gate via `composer hooks:enable` (see `docs/harness.md`).
- PHP tests: `./vendor/bin/pest` (or a specific file, e.g. `./vendor/bin/pest tests/Feature/Livewire/TaskListTest.php`)
- Static analysis: `composer analyse` (Larastan, level 5, `app/` + `database/factories/` + `database/seeders/`)
- Static analysis (Pest config): `composer analyse:tests` (level 5, `tests/Pest.php` + `tests/TestCase.php`)
- Frontend build: `npm run build` after Blade, JavaScript, or CSS changes
- JavaScript lint and type check: `npm run lint` and `npm run typecheck` after project JavaScript/TypeScript changes
- After significant calendar UI changes, update `docs/mobile-manual-qa.md` with real-device checks. Keep its checklist in sync with calendar UI changes.

### UI verification

- Read the "UI検証" section in `resources/views/AGENTS.md` before any UI work (`resources/views/`, `resources/css/`, or `resources/js/`) and follow it; that section is the single source of truth for the procedure.
- Routine visual checks use the `chrome-devtools-cli` skill (CLI via shell, not MCP); Playwright MCP is reserved for `/e2e-probe`.
- Once a UI change is settled, run `/ui-check`; use `/e2e-probe` only when `npm run test:e2e` fails.

### Commits

- After each implementation unit, review the diff and commit that logical change separately.
- Use Conventional Commits in English (`fix`, `feat`, `docs`, `test`, `style`, `chore`), describing intent rather than listing files.
- Before committing, run the required checks above for the files changed.
- Check `git status` before staging.

## Safety

- Never run `migrate:fresh`, `migrate:reset`, `db:wipe`, or `git reset --hard` without explicit user permission.
- Never expose or commit `.env` files, credentials, secret keys, or VAPID private keys. Generate VAPID keys only with `php artisan webpush:vapid`.
- Never bypass the `.githooks/` pre-commit gate with `--no-verify`. The hook is a local sensor only; CI is the final gate (see `docs/harness.md`).

## Laravel Boost (OpenCode MCP)

- Boost is installed and exposed to OpenCode only through `opencode.jsonc`.
- Use Boost for version-specific documentation and application inspection. Its generic guidance is reference material and does not override project rules.
- `php artisan boost:update` may regenerate generic guidance. Review it as reference; do not copy it into these instruction files.
- Boost database tools use the configured dev MySQL database. Never access `database/e2e.sqlite` or other SQLite files through them.
- The Boost `tinker` tool requires explicit user approval (`laravel-boost_tinker → ask` in `opencode.jsonc`).
