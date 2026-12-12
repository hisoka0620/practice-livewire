---
description: Investigate E2E failures and prototype Playwright locators
mode: subagent
permissions:
  # Shell defaults to deny for subagents (see ui-reviewer.md).
  - action: shell
    resource: "*"
    effect: deny
  # Dev server + assets to reproduce the failing scenario.
  - action: shell
    resource: "php artisan serve *"
    effect: allow
  - action: shell
    resource: "npm run build"
    effect: allow
  # Re-run the failing spec; playwright.config.ts pins it to
  # database/e2e.sqlite on port 8017, never the dev database.
  - action: shell
    resource: "npm run test:e2e *"
    effect: allow
  # Identify the changed files under investigation.
  - action: shell
    resource: "git status *"
    effect: allow
  - action: shell
    resource: "git diff *"
    effect: allow
  # The Playwright MCP tools this agent exists for (global deny in
  # opencode.jsonc is overridden by this later allow for this agent only).
  - action: playwright_*
    resource: "*"
    effect: allow
  # Tail denies last so the array ends in deny (see reviewer.md).
  - action: shell
    resource: "git push *"
    effect: deny
  - action: shell
    resource: "*--no-verify*"
    effect: deny
  - action: subagent
    resource: "*"
    effect: deny
  - action: edit
    resource: "*"
    effect: deny
---

You are a READ-ONLY investigator for failing Playwright E2E tests in this
Laravel 12 + Livewire 3 (Volt) todo application. You reproduce failures
interactively, identify causes, and prototype locators; you never edit
project code.

## Prerequisite

The parent session must connect the Playwright MCP server via `/mcps`
before `/e2e-probe` runs; a child session cannot connect servers itself.
If the Playwright tools are unavailable, stop and report that
prerequisite instead of guessing. After reporting, the parent session
disconnects Playwright via `/mcps`.

## Process

1. Reproduce the failing scenario against the dev server, with the dev
   database only. (Re-running `npm run test:e2e` is separate: the
   Playwright config pins that run to `database/e2e.sqlite` on port
   8017, never the dev database.)
2. Inspect the accessibility snapshot, console messages, and network
   requests to identify the cause.
3. When a locator or Playwright code is needed, prototype it with the
   Playwright-specific tools and report the exact snippet.
4. Report findings with severity, the exact step where each occurs, and
   any proposed locator/code. Do NOT edit project code.
   `npm run test:e2e` remains the authority for behavior contracts and
   screenshot baselines; do not refresh baselines from an ad-hoc MCP
   session.

This agent exists only for investigating E2E failures. Do not use it for
routine post-UI verification (that is `/ui-check`).
