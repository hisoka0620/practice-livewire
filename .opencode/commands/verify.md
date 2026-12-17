---
description: Run the unified verification gate (composer verify)
---

Run the unified verification: `composer verify $ARGUMENTS`. With no arguments this runs every check (Pint check-only, PHPStan x2, ESLint, typecheck, build, calendar unit tests, Pest); arguments are appended to the final Pest step, so `/verify tests/Feature/Livewire/TaskListTest.php` narrows only the test run. Report the result per step. Use `/test` for a quick Pest-only run while iterating; `/verify` is the full gate. If a failure was introduced by this session's changes, apply the smallest fix and re-run. Otherwise explain each cause and wait for my approval before editing code.
