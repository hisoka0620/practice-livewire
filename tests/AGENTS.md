# AGENTS.md — `tests/` (Pest 4 / Playwright)

Rules for tests under `tests/`. Cross-cutting language, commit, and safety
rules live in the root `AGENTS.md`.

## Requirements

- `docs/requirements.md` §6 (acceptance criteria) is the checklist for main
  flows and authorization coverage.

## Layout & Naming

- `tests/Feature/...` mirrors the target code layout (`Livewire/`,
  `Application/`, `Auth/`, `Settings/`, ...).
- `tests/Unit/...` holds pure logic tests. `tests/Unit/JavaScript/` holds
  Node tests run with `npm run test:unit:calendar`.
- PHP test files end with `*Test.php`. Do not rename existing test methods
  without reason.
- Feature tests use `Tests\TestCase` through
  `uses(TestCase::class)->in('Feature')` in `tests/Pest.php`. Unit tests that
  need Laravel bootstrap must opt in explicitly.
- Use factories for persisted test data and `RefreshDatabase` when a test
  requires database isolation. Keep time-dependent tests deterministic with
  Laravel time helpers.
- Cover relevant success and failure cases, including cross-user access,
  validation, and boundary conditions.
- Write tests using Pest. Do not remove tests without approval. Use specific
  assertion helpers such as `assertForbidden()` and `assertNotFound()` for
  response status codes.
- For Livewire component tests, use `Livewire::test(...)` assertions such as
  `assertSet`, `call`, and `assertSee`, plus `assertSeeLivewire` for
  page-level component checks. Detailed patterns live in the
  `testing-best-practices` and `livewire-development` skills.
- Verify Pest/Livewire API syntax with Boost `search-docs` when unsure;
  test design guidance lives in the `testing-best-practices` skill.

## Environment

`phpunit.xml` configures the test environment. Do not weaken or override it:

- SQLite `:memory:`
- `QUEUE_CONNECTION=sync`
- Array cache/session/mail drivers; Pulse and Telescope disabled

## Timezone Pinning

- Calendar tests are pinned to `America/Los_Angeles`; the JS unit-test
  command sets `TZ`, and Playwright's server uses that timezone.
- Do not change the pinned timezone or expectations to fit a local timezone.
  Fix the code, or discuss changing the pin with the user.

## E2E (Playwright)

- Specs live in `tests/e2e/`. Run one spec with
  `npm run test:e2e -- tests/e2e/<spec>.spec.ts`.
- Playwright runs on port **8017** with `database/e2e.sqlite`. Never use
  `database.sqlite` or the dev MySQL database for E2E.
- The connection uses WAL mode and a 5-second busy timeout. Keep
  `DB_JOURNAL_MODE` and `DB_BUSY_TIMEOUT` in sync between
  `playwright.config.ts` and `tests/e2e/global-setup.ts`.
- `E2E_SEED_TOKEN` is configured for the server in `playwright.config.ts`;
  its single source is `tests/e2e/support/env.ts`.
- Tests needing fixtures seed a dedicated account per test through the
  test-only `POST /testing/seed` endpoint. Use
  `seedAndOpenCalendar(page, tasks)` from `support/seed.ts`; do not create
  fixture clusters through the task dialog unless testing that dialog.
- Payload deadlines are ISO strings with an explicit UTC offset. Extend
  `tests/Feature/Testing/E2eSeedEndpointTest.php` if the seed payload contract
  changes.
- Specs without their own fixtures use their spec-specific seeded user.
  `support/calendar.ts` derives the account from the spec filename.
  Never revert to a shared user; pass an explicit email only for accounts
  outside this convention.
- `--repeat-each` is safe for tests seeding their own account. Repeated
  spec-user tests can collide on tasks; combine multiple workers and repeats
  only when every repeated test calls `seedAndOpenCalendar`.
- `pretest:e2e` runs `npm run test:unit:calendar` and `npm run build`.
- Prefer stable roles and `data-*` selectors over generated classes. Reuse
  shared helpers in `tests/e2e/support/` (`fixtures.ts`, `page-objects.ts`,
  `geometry.ts`, `calendar.ts`, `seed.ts`, `touch.ts`).
- Screenshot baselines are sensitive to the host's font rendering; CI skips
  them with `--grep-invert` and runs the behavior contracts. Refresh baselines
  only for an intentional visual change, verified side by side.

## Touch & Gesture E2E

- Do not fake touch gestures with `dispatchEvent(new TouchEvent(...))`.
  Compose real touch input with the CDP helpers in
  `tests/e2e/support/touch.ts` (`touchDrag`, `interpolate`).
- Do not freeze the browser clock for gesture tests; timer-driven long
  presses and animations will not run. Pin the clock only to stabilize
  rendered dates, and navigate to the target month.
- Keep gesture endpoints inside the rendered grid. Scrolling between
  touchstart and touchend can switch FullCalendar into scroll mode.

## E2E vs Manual QA

- Test UI mechanisms that viewport emulation can verify in E2E (event
  handlers, selection snapping, localStorage restore, drag activation, and
  saved-data effects).
- Track device-dependent behavior that emulation cannot reproduce in
  `docs/mobile-manual-qa.md` (dynamic viewport, real font metrics, real touch,
  and rotation). Reference the relevant checklist section in the spec comment
  when a behavior is only testable on a real device.
- Decide the E2E/manual split before writing a test.

## Failure Discipline

- If a test fails because of a change, fix the change; do not weaken or delete
  assertions to get a green run.
- Report unrelated failures instead of fixing unrelated code.
- Use the configured synchronous queue by default; do not start resident
  or out-of-process queue workers in tests.
- Exception: asynchronous queue integration tests may, within the test
  process only, switch the queue connection to `database` and process
  queued jobs in-process with `queue:work --once`, bounded to the named
  queue with explicit tries/timeout, with the network/channel boundary
  mocked. Reset worker static state between tests.
- Apply this exception only when the test must verify queue lifecycle
  behaviour (retry/backoff, max tries, failed_jobs); tests that only
  assert enqueueing should use the queue fake or the synchronous queue.

## Verify

- Run `composer analyse:tests` after changing `tests/Pest.php` or
  `tests/TestCase.php` (Pest configuration, level 5).
- Full test-suite analysis is deferred until `pestphp/pest-plugin-phpstan`
  supports Pest 4 / PHP 8.2. Do not add magic-method stubs, broad `ignoreErrors`,
  or a baseline as a workaround.
