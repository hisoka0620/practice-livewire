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
- After implementing a screen, compare it with its reference in a live browser using the `chrome-devtools-cli` skill; use the widths listed in "UI verification with chrome-devtools-cli".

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
- PHP formatting: `vendor/bin/pint --dirty` after PHP changes
- PHP tests: `./vendor/bin/pest` (or a specific file, e.g. `./vendor/bin/pest tests/Feature/Livewire/TaskListTest.php`)
- Static analysis: `composer analyse` (Larastan, level 5, `app/` + `database/factories/` + `database/seeders/`)
- Static analysis (Pest config): `composer analyse:tests` (level 4, `tests/Pest.php` + `tests/TestCase.php`)
- Frontend build: `npm run build` after Blade, JavaScript, or CSS changes
- JavaScript lint and type check: `npm run lint` and `npm run typecheck` after project JavaScript/TypeScript changes
- After significant calendar UI changes, update `docs/mobile-manual-qa.md` with real-device checks. Keep its checklist in sync with calendar UI changes.

### UI verification with chrome-devtools-cli

- Use the `chrome-devtools-cli` skill for all UI implementation and routine visual review in `resources/views/`, `resources/css/`, or `resources/js/` (especially responsive and calendar work). Load it before iterating on markup or styles. Playwright MCP is not part of this routine flow (see "Playwright MCP (on demand)" below).
- A project `postToolUse` hook injects a short reminder only after a UI file edit; when it appears, load the skill immediately. No hook runs before build or E2E commands.
- Drive the live dev server with the CLI: `new_page`, `resize_page`, `take_snapshot`, `take_screenshot`, `get_css_styles`, and `evaluate_script`. The background server starts implicitly, so do not run `start`/`status`/`stop` before each use. Inspect the relevant widths (320, 375, 390, 480, 639, 768, 1024, 1440).
- Diagnose layout and cascade problems in the live browser with `get_css_styles` (matched rules, `@media`, computed values) and `evaluate_script` (`getBoundingClientRect`, `getComputedStyle`) instead of adding throwaway E2E specs or repeating full rebuild/test cycles.
- When a transient UI glitch is suspected, instrument event listeners before the action to record state, then turn a reproduction into an E2E test.
- Routine visual review runs as an isolated read-only subagent via `/ui-check`; it uses the same CLI and returns findings only, never fixes.
- Keep Playwright E2E for behavior contracts and screenshot baselines; refresh baselines only for intentional visual changes.
- The CLI is deliberately not registered as an MCP server and no extra skills are added; invoke it through the skill and shell commands only.

### Playwright MCP (on demand)

- Playwright MCP is disconnected by default and denied globally; only the `e2e-prober` subagent may use it via `/e2e-probe`.
- Connect it from the parent session with `/mcps` before running `/e2e-probe`; the child session cannot connect servers itself. Disconnect it again when the investigation is done.
- Call it only for: interactive reproduction of a failing `npm run test:e2e` case; prototyping locators or Playwright code for a spec; verifying behavior in an independent browser when CLI page state may be stale or contaminated; dialogs, tabs, or wait-sensitive scenarios; browser-engine-specific checks.
- Do not call it for routine styling iteration, CSS cascade diagnosis (`get_css_styles` is CLI-only), routine width checks, Lighthouse audits, or network mocking. Use the CLI for those.
- `npm run test:e2e` remains the authority for behavior contracts and screenshot baselines; do not refresh baselines from an ad-hoc MCP session.

### Post-implementation UI verification

- While iterating on markup or styles, keep using the CLI directly in the current session. Do not run `/ui-check` or `/e2e-probe` until the UI change is settled.
- Once a UI change is settled (or before committing any UI file), run the isolated visual review via `/ui-check`, which launches the `ui-reviewer` subagent using the CLI. It reports findings only; the parent session applies fixes.
- If `npm run test:e2e` fails or a failing case needs interactive reproduction, connect playwright with `/mcps` in the parent session and run `/e2e-probe <details>`; disconnect afterwards. This is reactive investigation, not a routine post-UI check.
- A UI change that may affect behavior contracts or screenshot baselines: review with `/ui-check`, then run `npm run test:e2e`; investigate failures with `/e2e-probe`. Refresh baselines only for intentional visual changes.
- When a transient glitch is suspected, instrument listeners with the CLI and turn the reproduction into an E2E test rather than reaching for `/e2e-probe`.

### Commits

- After each implementation unit, review the diff and commit that logical change separately.
- Use Conventional Commits in English (`fix`, `feat`, `docs`, `test`, `style`, `chore`), describing intent rather than listing files.
- Before committing, run the required checks above for the files changed.
- Check `git status` before staging.

## Safety

- Never run `migrate:fresh`, `migrate:reset`, `db:wipe`, or `git reset --hard` without explicit user permission.
- Never expose or commit `.env` files, credentials, secret keys, or VAPID private keys. Generate VAPID keys only with `php artisan webpush:vapid`.

## Laravel Boost (OpenCode MCP)

- Boost is installed and exposed to OpenCode only through `opencode.jsonc`.
- Use Boost for version-specific documentation and application inspection. Its generic guidance is reference material and does not override project rules.
- `php artisan boost:update` may regenerate generic guidance. Review it as reference; do not copy it into these instruction files.
- Boost database tools use the configured dev MySQL database. Never access `database/e2e.sqlite` or other SQLite files through them.
- The Boost `tinker` tool requires explicit user approval (`laravel-boost_tinker → ask` in `opencode.jsonc`).
