---
applyTo: "tests/**,phpunit.xml,playwright.config.ts"
---

# `tests/` — Pest 4 / Playwright

Source of truth: `tests/AGENTS.md`.

## Layout and naming

- `tests/Feature/...` mirrors app layout (`Livewire/`, `Application/`, `Auth/`, `Settings/`, …). A class in `app/Application/Tasks/` gets a test under `tests/Feature/Application/Tasks/`.
- `tests/Unit/...`: pure logic (Enums, Presenters, Support, Application). `tests/Unit/JavaScript/`: Node tests outside Pest (`calendar-*.test.js` via `npm run test:unit:calendar`).
- PHP files end with `*Test.php`. Do not rename existing test methods without reason.
- Feature tests use `Tests\TestCase` via `uses(TestCase::class)->in('Feature')` in `tests/Pest.php`. Unit tests that need Laravel must opt in.
- Cover happy path and edges. For tasks: cross-user access, validation, empty/invalid filters, completion, deadline boundaries.
- Use `RefreshDatabase` when persisting. Create data with factories. Keep time-dependent tests deterministic with Laravel time helpers.

## Environment (do not override)

Pinned in `phpunit.xml`: SQLite `:memory:`, `QUEUE_CONNECTION=sync`, array cache/session/mail, Pulse/Telescope off. Do not start real queue workers in tests.

## Timezone pinning

Calendar logic is pinned to `America/Los_Angeles` (JS unit script `TZ`; E2E server TZ). Fix code, not expectations, unless the user agrees to change the pin.

## E2E (Playwright)

- Specs: `tests/e2e/`. Example: `npm run test:e2e -- tests/e2e/<spec>.spec.ts`
- Run `npm run lint` to lint all project JavaScript/TypeScript, including unit
  tests, E2E tests, and root configuration files. Use 4-space indentation,
  double quotes, semicolons, and trailing commas in multiline lists.
- Run `npm run typecheck` to check all project JavaScript/TypeScript,
  including unit tests, E2E files, and the Service Worker using TypeScript
  `checkJs`.
- Run both lint and type checking after adding or changing JS/TS test files.
- Server port **8017**, database `database/e2e.sqlite` (never `database.sqlite` / MySQL).
- `pretest:e2e` runs `npm run build`. Prefer stable roles and `data-*` over generated class names.

## Failure discipline

If your change breaks a test, fix the change. Do not weaken or delete assertions to go green. If a failure is unrelated, report it instead of “fixing” other code. Do not change production code merely to make a test pass without confirming the behavior is intended.
