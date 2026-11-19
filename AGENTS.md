# AGENTS.md

## Project Overview & Tech Stack

Personal Todo application with calendar view & web push notifications.

- **Backend:** PHP 8.2+, Laravel 12, Livewire 3.7 (Volt), Pest 4
- **Frontend:** Flux UI 2, Tailwind CSS 4, Alpine.js 3.14, Vite 7, FullCalendar 6
- **Database/Queue:** MySQL (dev/prod), SQLite `:memory:` (Pest testing), `e2e.sqlite` (E2E testing), Database Queue

---

## Requirements Source of Truth

- **`docs/requirements.md`** is the authoritative source for functional, screen, and non-functional requirements and the acceptance criteria (§6).
- Do not duplicate requirement details into AGENTS.md files — reference the doc's section numbers instead (each nested `AGENTS.md` points to its relevant sections).

## Instruction Precedence

- `docs/requirements.md` is authoritative for product behavior and acceptance criteria.
- This root file defines repository-wide conventions; the nearest directory `AGENTS.md` adds rules for its area.
- When generic framework or tool guidance conflicts with this repository's requirements, architecture, safety rules, or commands, follow the repository-specific guidance. Use framework documentation to verify API details, not to override project conventions.

## Design References

- `docs/design/DESIGN.md` documents the design system the app already uses. It is the source of truth for colors, typography, radius, and component styles.
- `docs/design/screenshot/*.png` (Stitch screenshots) are references for layout, structure, and proportions only. When a screenshot's colors or fonts differ from `DESIGN.md`, follow `DESIGN.md`.
- Read only the files for the screen being implemented. Do not read `docs/design/stitch/*.html` unless asked.
- Never copy Stitch HTML or its Tailwind config. Recreate the design with Flux UI components and the project's Tailwind 4 setup.
- After implementing, compare the result with the screenshot at 320px, 768px, and 1440px.

### Stitch MCP Usage

- Use Stitch MCP only to reference screens already generated in Stitch projects (read-only; mutation/generation tools are disabled via permissions).
- Enumerate screens first (`list_screens` / `get_project`) and present titles only. Never download anything until the user identifies the target screen(s).
- To inspect a target screen, save its screenshot (from `get_screen` downloadUrl) into the session temp directory and `read` it inline. Never write any file into the repository (e.g., `docs/design/`).
- Never echo `htmlCode`, `designTheme`, or raw tool JSON into the conversation. Do not re-list screens once IDs are known. `download_file` is denied by permissions (base64 costs tokens without enabling vision).

---

## Token & Context Optimization Rules

- **Do not read heavy or generated files:** Avoid reading `/vendor/`, `/node_modules/`, `/storage/`, `/public/build/`, build outputs, or SQLite database files (`*.sqlite`) to save context and tokens.
- **Targeted search only:** When searching for files, narrow down to specific layers (e.g., `app/Application/Tasks/`, `app/Livewire/`, `resources/js/`) instead of scanning the entire repository.
- **Design docs scope:** Read only the design files for the screen being implemented; do not read `docs/design/stitch/*.html` unless asked (see Design References).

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
- **Code Formatting:** `vendor/bin/pint --dirty` (run before finalizing changes; do not run `vendor/bin/pint --test` — run `vendor/bin/pint` directly to fix issues)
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

- **Flux UI:** Use only the free edition and its available components. Do not use Pro-only components or features.
- **Web Push / VAPID:** Managed via `php artisan webpush:vapid`. Never print, read, or commit `.env` or VAPID private keys.

Livewire 3 conventions and deadline semantics moved to `app/AGENTS.md`;
timezone pinning and the test database scope moved to `tests/AGENTS.md`.

---

## Safety & Prohibited Actions

- ❌ **DO NOT** run destructive commands (`migrate:fresh`, `migrate:reset`, `db:wipe`, `git reset --hard`) without explicit user permission.
- ❌ **DO NOT** commit `.env` files, credentials, or secret keys.
- ❌ **DO NOT** use PHP 8.3/8.4-only syntax (e.g., typed class constants, `#[\Override]`), as the project targets PHP 8.2+.

## Laravel Boost (OpenCode MCP)

- Installed with `composer require --dev laravel/boost` and exposed to **OpenCode only** (`opencode.jsonc`).
- Use Boost tools for version-specific documentation and application inspection. Their generic recommendations do not override this repository's conventions.
- `php artisan boost:update` may regenerate generic guidance. Review it as reference material; do not redistribute it verbatim into project instruction files.
- MCP DB tools (`database-schema`, `database-query`) operate on the dev MySQL database configured in this environment. Never touch `database/e2e.sqlite` or any `*.sqlite` files through MCP tools.
- The `tinker` MCP tool requires explicit user approval (`permissions` rule `laravel-boost_tinker → ask` in `opencode.jsonc`).
===

The generated Laravel Boost guidelines below are reference material only. Follow the repository-specific instructions above and in the nearest `AGENTS.md` whenever they differ.

<laravel-boost-guidelines>
=== foundation rules ===

# Laravel Boost Guidelines

The Laravel Boost guidelines are specifically curated by Laravel maintainers for this application. These guidelines should be followed closely to enhance the user's satisfaction building Laravel applications.

## Foundational Context
This application is a Laravel application and its main Laravel ecosystems package & versions are below. You are an expert with them all. Ensure you abide by these specific packages & versions.

- php - 8.5.2
- laravel/framework (LARAVEL) - v12
- laravel/prompts (PROMPTS) - v0
- livewire/flux (FLUXUI_FREE) - v2
- livewire/livewire (LIVEWIRE) - v3
- livewire/volt (VOLT) - v1
- laravel/mcp (MCP) - v0
- laravel/pint (PINT) - v1
- laravel/sail (SAIL) - v1
- pestphp/pest (PEST) - v4
- phpunit/phpunit (PHPUNIT) - v12
- alpinejs (ALPINEJS) - v3
- tailwindcss (TAILWINDCSS) - v4
- eslint (ESLINT) - v10

## Conventions
- You must follow all existing code conventions used in this application. When creating or editing a file, check sibling files for the correct structure, approach, naming.
- Use descriptive names for variables and methods. For example, `isRegisteredForDiscounts`, not `discount()`.
- Check for existing components to reuse before writing a new one.

## Verification Scripts
- Do not create verification scripts or tinker when tests cover that functionality and prove it works. Unit and feature tests are more important.

## Application Structure & Architecture
- Stick to existing directory structure - don't create new base folders without approval.
- Do not change the application's dependencies without approval.

## Frontend Bundling
- If the user doesn't see a frontend change reflected in the UI, it could mean they need to run `npm run build`, `npm run dev`, or `composer run dev`. Ask them.

## Replies
- Be concise in your explanations - focus on what's important rather than explaining obvious details.

## Documentation Files
- You must only create documentation files if explicitly requested by the user.


=== boost rules ===

## Laravel Boost
- Laravel Boost is an MCP server that comes with powerful tools designed specifically for this application. Use them.

## Artisan
- Use the `list-artisan-commands` tool when you need to call an Artisan command to double check the available parameters.

## URLs
- Whenever you share a project URL with the user you should use the `get-absolute-url` tool to ensure you're using the correct scheme, domain / IP, and port.

## Tinker / Debugging
- You should use the `tinker` tool when you need to execute PHP to debug code or query Eloquent models directly.
- Use the `database-query` tool when you only need to read from the database.

## Reading Browser Logs With the `browser-logs` Tool
- You can read browser logs, errors, and exceptions using the `browser-logs` tool from Boost.
- Only recent browser logs will be useful - ignore old logs.

## Searching Documentation (Critically Important)
- Boost comes with a powerful `search-docs` tool you should use before any other approaches. This tool automatically passes a list of installed packages and their versions to the remote Boost API, so it returns only version-specific documentation specific for the user's circumstance. You should pass an array of packages to filter on if you know you need docs for particular packages.
- The 'search-docs' tool is perfect for all Laravel related packages, including Laravel, Inertia, Livewire, Filament, Tailwind, Pest, Nova, Nightwatch, etc.
- You must use this tool to search for Laravel-ecosystem documentation before falling back to other approaches.
- Search the documentation before making code changes to ensure we are taking the correct approach.
- Use multiple, broad, simple, topic based queries to start. For example: `['rate limiting', 'routing rate limiting', 'routing']`.
- Do not add package names to queries - package information is already shared. For example, use `test resource table`, not `filament 4 test resource table`.

### Available Search Syntax
- You can and should pass multiple queries at once. The most relevant results will be returned first.

1. Simple Word Searches with auto-stemming - query=authentication - finds 'authenticate' and 'auth'
2. Multiple Words (AND Logic) - query=rate limit - finds knowledge containing both "rate" AND "limit"
3. Quoted Phrases (Exact Position) - query="infinite scroll" - Words must be adjacent and in that order
4. Mixed Queries - query=middleware "rate limit" - "middleware" AND exact phrase "rate limit"
5. Multiple Queries - queries=["authentication", "middleware"] - ANY of these terms


</laravel-boost-guidelines>
