# AGENTS.md — `tests/` (Pest 4 / Playwright)

Rules for tests under `tests/`. Cross-cutting rules (language, commits,
safety) live in the root `AGENTS.md`.

## Requirements

- `docs/requirements.md` §6 (acceptance criteria) is the checklist for test
  coverage of main flows and authorization.

## Layout & Naming

- `tests/Feature/...` mirrors the target code layout (`Livewire/`,
  `Application/`, `Auth/`, `Settings/`, ...). Follow the mirror when adding
  tests, e.g. a new class in `app/Application/Tasks/` gets
  `tests/Feature/Application/Tasks/<Name>Test.php` or its equivalent.
- `tests/Unit/...` holds pure logic tests (Enums, Presenters, Support,
  Application). `tests/Unit/JavaScript/` holds Node unit tests that run
  outside Pest (`calendar-*.test.js` via `npm run test:unit:calendar`).
- Files end with `*Test.php`; only `timestamp` failures aside, never rename
  existing test methods without reason.
- Feature tests get `Tests\TestCase` via `uses(TestCase::class)->in('Feature')`
  in `tests/Pest.php`. Unit tests that need Laravel bootstrap must opt in
  explicitly.

## Environment (already configured, do not override)

Configured in `phpunit.xml` — never weaken these:

- SQLite `:memory:` (`DB_CONNECTION` / `DB_DATABASE`)
- `QUEUE_CONNECTION=sync`
- Array cache/session/mail drivers, `PULSE_ENABLED`/`TELESCOPE_ENABLED` false

## Timezone Pinning

- Calendar logic is pinned to `America/Los_Angeles` (JS unit tests force
  `TZ` via the npm script; E2E runs the server in that TZ).
- Never change pinned tests or their expectations to fit a local timezone.
  Fix the code, not the expectation — or discuss with the user before
  touching the pins.

## E2E (Playwright)

- Specs live in `tests/e2e/`. Run one spec:
  `npm run test:e2e -- tests/e2e/<spec>.spec.ts`
- Run `npm run lint` to lint all project JavaScript/TypeScript, including unit
  tests, E2E tests, and root configuration files.
- Run `npm run typecheck` to check all project JavaScript/TypeScript,
  including `tests/Unit/JavaScript`, E2E files, app scripts, root
  configuration, and the Service Worker with TypeScript `checkJs`.
- Run both commands after adding or changing JavaScript or TypeScript test
  files; keep all new project-owned files within the lint and type-check scope.
- E2E TypeScript follows the project's ESLint recommended rules and the
  shared JavaScript style rules: 4-space indentation, double quotes,
  semicolons, and trailing commas in multiline lists.
- Playwright serves the app on port **8017** using `database/e2e.sqlite`
  (never `database.sqlite` / MySQL data). The connection runs in WAL mode
  with a 5s busy timeout (`DB_JOURNAL_MODE` / `DB_BUSY_TIMEOUT` in
  `playwright.config.ts` and `tests/e2e/global-setup.ts`) so parallel workers
  sharing the file wait on write contention instead of failing with
  "database is locked". Keep those env keys in sync in both files; the
  seed token (`E2E_SEED_TOKEN`) is only needed by the running server and
  lives in `playwright.config.ts` (single source:
  `tests/e2e/support/env.ts`).
- Tests that need fixture data seed a dedicated account **per test**
  through the test-only `POST /testing/seed` endpoint (registered only when
  `APP_ENV=testing`, token-guarded via `X-E2E-Seed-Token`; see
  `config/e2e.php`, `app/Http/Controllers/Testing/E2eSeedController.php`,
  and `support/seed.ts` — call `seedAndOpenCalendar(page, tasks)`). Payload
  deadlines are ISO strings with an explicit UTC offset; the endpoint
  converts them to the application timezone exactly like the create dialog,
  so seeded data and dialog-created data are interchangeable. Do not build
  fixture clusters through the create-task dialog — reserve that path for
  tests whose subject is the dialog flow itself.
- The endpoint is covered by `tests/Feature/Testing/E2eSeedEndpointTest.php`;
  extend that file when its payload contract changes.
- Specs without their own fixtures sign in as the spec's seeded user:
  `support/calendar.ts` derives `calendar-<name>@example.test` from the
  spec's file name and `E2ESeeder` seeds one user (plus its fixture task)
  per spec. Parallel specs therefore never share task data, and one spec's
  failure residue cannot break another spec's assertions. Never revert to a
  shared user; pass an explicit email to `signInAndOpenCalendar` only for
  accounts that don't follow the file-name convention.
- `--repeat-each` is safe for tests that seed their own account (the seed
  email embeds the worker and repeat indexes), but repeats of a spec-user
  test still collide on that user's tasks. Keep multiple workers with
  repeats only when every repeated test calls `seedAndOpenCalendar`.
- `pretest:e2e` runs `npm run build` automatically. Running E2E requires
  explicit user approval in this project.
- Playwright selectors target Flux/Livewire markup; prefer stable roles and
  `data-*` attributes over generated class names.
- Shared helpers live in `tests/e2e/support/` (`calendar.ts` sign-in flow,
  `touch.ts` touch gestures). Reuse them instead of copying the machinery
  into a spec.

## Touch & Gesture E2E

- Playwright has no native touchmove-chain API. Never fake a touch gesture
  with `dispatchEvent(new TouchEvent(...))`: the events are untrusted, and
  libraries that rely on touch capture (FullCalendar attaches its
  touchmove/touchend listeners to the touchstart target) never see a real
  event stream. Compose gestures with the CDP helpers in
  `tests/e2e/support/touch.ts` (`touchDrag`, `interpolate`) instead.
- Do not pin the browser clock (`page.clock.install`) for gesture tests:
  long-press timers, revert animations, and mirror teardowns are all
  `setTimeout`-based and never fire under a frozen clock, which produces
  order-of-flushing races that flake between runs. Pin the clock only to
  stabilize rendered dates, and reach the wanted month by navigation when
  the gesture must run on real time.
- Keep gesture endpoints inside the rendered grid (a desktop-size touch
  viewport such as 1280×900 keeps the six-row month grid fully on screen);
  scrolling between touchstart and touchend flips FullCalendar into scroll
  mode.

## E2E vs Manual QA Split

- Cover UI **mechanisms** that an emulated viewport can verify in E2E:
  event handlers, selection snapping, localStorage restore, drag
  activation rules, saved-data effects.
- Cover things emulation cannot reproduce in `docs/mobile-manual-qa.md`:
  the real dynamic viewport (browser UI shrinking the fold), real font
  metrics, real touch (momentum scrolling, long-press system gestures,
  rotation). When a mechanism is only reachable there (e.g. long-press
  drags within the mobile fold), reference the manual checklist section
  from the spec comment instead of forcing an E2E through an impossible
  viewport.
- Decide this split when adding a UI behavior — before writing the test,
  not after E2E attempts fail.

## Failure Discipline

- If a test fails because of your change, fix the change (or the smallest
  relevant code path). Do not weaken or delete assertions just to get green.
- If a test fails but you did not cause it, report it to the user instead
  of "fixing" unrelated code.
- Run tests with `QUEUE_CONNECTION=sync` implicit (already configured);
  do not spin up real queue workers in tests.

---

# Laravel Boost Guidelines (redistributed from root, v1.8.5)

The sections below were moved verbatim out of the root `<laravel-boost-guidelines>`
block so they are only loaded when this directory is touched. On conflicts,
**Boost rules take precedence** over the project rules above (per user decision).
Note the Boost command examples (`php artisan test`) and the Boost browser-test
location (`tests/Browser/`) may differ from this project's own conventions
(`./vendor/bin/pest`, `tests/e2e/` Playwright) — Boost wins per the decision
above, and the root `Commands & Workflow` section remains the project source
of truth for routine commands.
After `php artisan boost:update`, re-distribute regenerated sections from the
root block into the matching nested `AGENTS.md` files.

=== tests rules ===

## Test Enforcement

- Every change must be programmatically tested. Write a new test or update an existing test, then run the affected tests to make sure they pass.
- Run the minimum number of tests needed to ensure code quality and speed. Use `php artisan test` with a specific filename or filter.


=== pest/core rules ===

## Pest
### Testing
- If you need to verify a feature is working, write or update a Unit / Feature test.

### Pest Tests
- All tests must be written using Pest. Use `php artisan make:test --pest {name}`.
- You must not remove any tests or test files from the tests directory without approval. These are not temporary or helper files - these are core to the application.
- Tests should test all of the happy paths, failure paths, and weird paths.
- Tests live in the `tests/Feature` and `tests/Unit` directories.
- Pest tests look and behave like this:
<code-snippet name="Basic Pest Test Example" lang="php">
it('is true', function () {
    expect(true)->toBeTrue();
});
</code-snippet>

### Running Tests
- Run the minimal number of tests using an appropriate filter before finalizing code edits.
- To run all tests: `php artisan test`.
- To run all tests in a file: `php artisan test tests/Feature/ExampleTest.php`.
- To filter on a particular test name: `php artisan test --filter=testName` (recommended after making a change to a related file).
- When the tests relating to your changes are passing, ask the user if they would like to run the entire test suite to ensure everything is still passing.

### Pest Assertions
- When asserting status codes on a response, use the specific method like `assertForbidden` and `assertNotFound` instead of using `assertStatus(403)` or similar, e.g.:
<code-snippet name="Pest Example Asserting postJson Response" lang="php">
it('returns all', function () {
    $response = $this->postJson('/api/docs', []);

    $response->assertSuccessful();
});
</code-snippet>

### Mocking
- Mocking can be very helpful when appropriate.
- When mocking, you can use the `Pest\Laravel\mock` Pest function, but always import it via `use function Pest\Laravel\mock;` before using it. Alternatively, you can use `$this->mock()` if existing tests do.
- You can also create partial mocks using the same import or self method.

### Datasets
- Use datasets in Pest to simplify tests which have a lot of duplicated data. This is often the case when testing validation rules, so consider going with this solution when writing tests for validation rules.

<code-snippet name="Pest Dataset Example" lang="php">
it('has emails', function (string $email) {
    expect($email)->not->toBeEmpty();
})->with([
    'james' => 'james@laravel.com',
    'taylor' => 'taylor@laravel.com',
]);
</code-snippet>


=== pest/v4 rules ===

## Pest 4

- Pest v4 is a huge upgrade to Pest and offers: browser testing, smoke testing, visual regression testing, test sharding, and faster type coverage.
- Browser testing is incredibly powerful and useful for this project.
- Browser tests should live in `tests/Browser/`.
- Use the `search-docs` tool for detailed guidance on utilizing these features.

### Browser Testing
- You can use Laravel features like `Event::fake()`, `assertAuthenticated()`, and model factories within Pest v4 browser tests, as well as `RefreshDatabase` (when needed) to ensure a clean state for each test.
- Interact with the page (click, type, scroll, select, submit, drag-and-drop, touch gestures, etc.) when appropriate to complete the test.
- If requested, test on multiple browsers (Chrome, Firefox, Safari).
- If requested, test on different devices and viewports (like iPhone 14 Pro, tablets, or custom breakpoints).
- Switch color schemes (light/dark mode) when appropriate.
- Take screenshots or pause tests for debugging when appropriate.

### Example Tests

<code-snippet name="Pest Browser Test Example" lang="php">
it('may reset the password', function () {
    Notification::fake();

    $this->actingAs(User::factory()->create());

    $page = visit('/sign-in'); // Visit on a real browser...

    $page->assertSee('Sign In')
        ->assertNoJavascriptErrors() // or ->assertNoConsoleLogs()
        ->click('Forgot Password?')
        ->fill('email', 'nuno@laravel.com')
        ->click('Send Reset Link')
        ->assertSee('We have emailed your password reset link!')

    Notification::assertSent(ResetPassword::class);
});
</code-snippet>

<code-snippet name="Pest Smoke Testing Example" lang="php">
$pages = visit(['/', '/about', '/contact']);

$pages->assertNoJavascriptErrors()->assertNoConsoleLogs();
</code-snippet>
