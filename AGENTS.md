# AGENTS.md

## Project Overview

Personal Todo application with calendar view and web-push notifications.

- **Backend:** PHP 8.2+, Laravel 12, Livewire 3 (Volt), Pest 4
- **Frontend:** Flux UI 2 (Free), Tailwind CSS 4, Alpine.js, Vite, FullCalendar 6
- **Database/Queue:** MySQL (dev/prod), SQLite `:memory:` (Pest), `database/e2e.sqlite` (E2E), database queue
- Exact patch versions live in `composer.lock` / `package-lock.json`; check with `composer show --direct` instead of recording them here.

## Instruction Precedence

1. Explicit user instructions and `docs/requirements.md` (product behavior and acceptance criteria).
2. Project-specific decisions in this file and the nearest directory `AGENTS.md`.
3. Laravel Boost Guidelines and Skills (generic framework conventions).
4. Official Laravel/Livewire/etc. documentation (verify APIs).
5. General development conventions.

When generic framework or tool guidance conflicts with the levels above it, follow the higher level and state the conflict. Use documentation and Boost `search-docs` to verify APIs, not to override project design.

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
- Prefer tests over ad-hoc verification scripts or tinker when tests cover the behavior.
- Detailed language rules live in the nearest `AGENTS.md`; generic framework/API detail lives in skills (see Skills Index below), not in `AGENTS.md` files:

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
- Formatting gate is check-only: `composer verify:php` runs `pint --test`, and verification must never modify files. `pint --dirty` is only for explicit, user-requested formatting fixes (e.g. the `/style` command): inspect the diff afterwards and confirm no unrelated files changed. This overrides Boost's generic Pint guideline.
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

### Branches

- Branch from latest `origin/main` only: limited-fetch `origin/main`, then
  `git switch -c <type>/<kebab-case> origin/main`. One purpose per branch;
  keep branches short-lived. Prefixes: `feat/` `fix/` `docs/` `refactor/`
  `test/` `chore/` `ci/` `style/`. Do not reintroduce a long-lived
  `develop` branch without a separate decision.
- Integrate through a PR to `main`; do not push to `main` directly
  (operational rule — see `docs/harness.md` for the Ruleset mechanism).
- Merge with a merge commit after the required `ci` and `quality` checks
  succeed; the human makes the merge decision (`--match-head-commit`).
- After merging, confirm post-merge CI on `main`, fast-forward local
  `main`, then retire the branch locally with `git branch -d` and remotely
  with `git push origin --delete` only after the SHA / ancestry / open-PR
  checks in `docs/harness.md`. Never use `-D` or force push to retire.

## Safety

- Never run `migrate:fresh`, `migrate:reset`, `db:wipe`, or `git reset --hard` without explicit user permission.
- Never expose or commit `.env` files, credentials, secret keys, or VAPID private keys. Generate VAPID keys only with `php artisan webpush:vapid`.
- Never bypass the `.githooks/` pre-commit gate with `--no-verify`. The hook is a local sensor only; CI is the final gate (see `docs/harness.md`).

## Laravel Boost Guidelines, Skills, and MCP

- Boost is installed and exposed to OpenCode only through `opencode.jsonc`. Selected Boost v2 guidelines are curated into the nested `AGENTS.md` files; the full generated `<laravel-boost-guidelines>` block is not committed. Regenerate in an isolated copy and redistribute by hand (see `docs/harness.md`) — never run `boost:update` in this tree without reviewing the block it appends or replaces.
- Use `search-docs` before changes that depend on Laravel-ecosystem APIs, behavior, configuration, or version-specific syntax; skip it for copy-only edits. Pass the `packages` filter when known, use several broad topic queries, and do not put package names in the query text.
- Conditional MCP use (Boost v2 tools only; `application-info` and `list-routes` no longer exist — use `php artisan route:list` / `php artisan list` instead):
  - `database-schema` before migration or model/schema changes; `database-query` is read-only by default — never write data without explicit confirmation. Boost database tools use the dev MySQL database; never point them at `database/e2e.sqlite` or other SQLite files.
  - `last-error`, `read-log-entries`, and `browser-logs` only when debugging logged errors; recent entries only. Routine UI verification still follows `resources/views/AGENTS.md` ("UI検証").
  - `get-absolute-url` when sharing a project URL with the user.
  - Tinker: the Boost v2 MCP catalog has no tinker tool — do not assume one exists. Prefer tests/factories and existing Artisan commands; when PHP execution is needed, use `php artisan tinker --execute '...'` with single quotes only, and never create models without approval. OpenCode's `laravel-boost_tinker → ask` rule in `opencode.jsonc` remains as an independent permission control, whether or not such a tool is exposed.
  - Do not call `record-rule` unless recording a rule was explicitly requested.
  - `php artisan config:show` prints env-derived values; keep its shell `ask` gate in mind.

### Skills Index

Generated Boost skills live in `.agents/skills/` (never hand-edit them) and win/lose to hand-written skills in `.opencode/skills/` as documented in `docs/harness.md`. Exclusions live in `config/boost.php` (`skills.exclude`).

| Skill | Source | Use for |
| --- | --- | --- |
| `laravel-livewire` | hand-written | Project-specific task features: TaskForm, TaskActions/TaskQuery, TaskPolicy, scoping, deadlines |
| `chrome-devtools-cli` | vendored | Routine UI verification (see `resources/views/AGENTS.md`) |
| `livewire-development` | Boost | Generic Livewire 3 APIs, components, testing |
| `volt-development` | Boost | Volt single-file components |
| `fluxui-development` | Boost | Flux UI components and patterns |
| `laravel-best-practices` | Boost | Generic Laravel PHP patterns (project conventions win) |
| `testing-best-practices` | Boost | Test design (environment/E2E rules in `tests/AGENTS.md` win) |
