# AGENTS.md — `resources/views/` (Blade / Flux UI 2)

Rules for Blade and Volt templates under `resources/views/`. Cross-cutting
conventions and required build checks live in the root `AGENTS.md`.

## Requirements & Design

- `docs/requirements.md` §4 (screens and display rules) and §5 (on-screen
  text) define screen requirements.
- `docs/design/DESIGN.md` defines colors, typography, radius, and component
  styles.

## Flux UI

- Use the free edition only. Do not use Pro-only components or features.
- Prefer available Flux components (`<flux:...>`) over hand-built markup.
- Never edit files under `vendor/livewire/flux*`. Local overrides belong in
  `resources/views/flux/`.
- Livewire component templates belong in `resources/views/livewire/`.

## View Responsibilities

- Do not query models or mutate state in Blade files.
- Avoid `@php` blocks except for simple presentation helpers. Compute values
  in Livewire components, form objects, or `app/Presenters/`.
- Volt may colocate UI code and markup, but task queries, mutations,
  validation, and authorization must follow the application-layer rules in
  `app/AGENTS.md`.
  - Follow the existing class-based or functional Volt style when adding a
    component. Generic Volt API and examples live in the
    `volt-development` skill; verify version-specific syntax with
    `search-docs`.

## Markup, Styling & Accessibility

- Use Tailwind CSS 4 utility classes. Do not add inline `style=""`
  attributes or CSS frameworks.
- Reusable styles belong in Flux components or `resources/css/`.
- Keep `data-*` attributes and Alpine `x-...` hooks consistent with
  `resources/js/`.
- Escape user-controlled values with Blade's `{{ }}` output. Render generated
  HTML only through an existing audited sanitization helper.
- Use semantic, keyboard-accessible controls with visible focus, labels, and
  accessible names for icon-only buttons. Modals must support Escape and
  restore focus.
- Keep list and calendar views responsive across supported screen sizes.

## Tailwind CSS 4 Utility Syntax

Tailwind can silently drop invalid utilities. Use canonical v4 forms:

- The important modifier is suffix-only: `px-1!`, `h-10!`, and
  `dark:text-green-400!`; variants precede the utility's trailing `!`.
- Small scale members use `shadow-xs`, `rounded-xs`, `blur-xs`,
  `backdrop-blur-xs`, and `drop-shadow-xs`.
- Use `outline-hidden` to suppress an outline while preserving box-shadow
  rings.
- Use replacements for removed utilities: `bg-black/*`, `text-black/*`,
  `shrink-*`, and `grow-*`.
- For unusual utilities, custom variants, or `@apply`, run the required
  frontend build from the root `AGENTS.md` and confirm the selector is
  emitted in the built CSS.

## Livewire Attributes

- `wire:model` is deferred by default; use `.live` and debounce only when
  immediate synchronization is required.
- A Livewire component template needs a single root element.
- In loops, give each item root a stable `wire:key` (e.g. the model ID);
  generic Livewire API and testing patterns live in the
  `livewire-development` skill.
- Alpine may orchestrate presentation; persistence must use Livewire actions
  that authorize inside the action method (see `app/AGENTS.md`).

## UI検証（UI Verification）

Single source of truth for UI verification across `resources/views/`,
`resources/css/`, and `resources/js/`. The root `AGENTS.md` only summarizes
this section; `resources/css/AGENTS.md` and `resources/js/AGENTS.md` point
here as well.

### chrome-devtools-cli

- Use the `chrome-devtools-cli` skill for all UI implementation and routine visual review in `resources/views/`, `resources/css/`, or `resources/js/` (especially responsive and calendar work). Load it before iterating on markup or styles. Playwright MCP is not part of this routine flow (see "Playwright MCP (on demand)" below).
- In Cursor, the project `postToolUse` hook (`.cursor/hooks.json`) injects a short reminder only after a UI file edit; when it appears, load the skill immediately. OpenCode has no equivalent hook, so load the skill directly after UI edits. No hook runs before build or E2E commands.
- Drive the live dev server with the CLI: `new_page`, `resize_page`, `take_snapshot`, `take_screenshot`, `get_css_styles`, and `evaluate_script`. The background server starts implicitly, so do not run `start`/`status`/`stop` before each use. Inspect the relevant widths (320, 375, 390, 480, 639, 768, 1024, 1440).
- Chrome's minimum window width is 500px, so `resize_page` cannot reach 375px (or 320px); use `emulate --viewport "<w>x<h>"` for widths below 500px.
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
