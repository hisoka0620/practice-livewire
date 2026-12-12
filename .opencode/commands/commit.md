---
description: Commit changes grouped by implementation unit
---

Create commits for the current changes. Run `vendor/bin/pint --dirty` if PHP files changed, then `composer verify` (Pint check-only, PHPStan, ESLint, typecheck, build, calendar unit tests, Pest) and fix any failure you introduced before continuing. If the working tree contains UI files (`resources/views/**`, `resources/css/**`, `resources/js/**`), launch the `ui-reviewer` subagent to run the isolated CLI visual review (`/ui-check`) before committing; resolve its findings or explicitly accept them first. Then review `git status` and `git diff`, split the working tree into logical implementation units, and create one Conventional Commit per unit in English (fix/feat/docs/test/style/chore). Verify AGENTS.md compliance for each unit. Never stage .env files, credentials, or secrets. Report the resulting commit list.
