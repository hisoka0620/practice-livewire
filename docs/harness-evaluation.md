# Harness Evaluation — metrics and task ledger

How the OpenCode harness for this project is measured, and the per-task
record used to judge whether harness changes actually help. Design
rationale for the harness itself lives in `docs/harness.md`; this file
is the measurement record.

## Principles

- `opencode stats` is the measurement base. It reports aggregates
  (sessions, prompts, steps, tokens, tool call outcomes), **not**
  whether a task succeeded. Treat its numbers as proxy indicators,
  never as a task success rate.
- Fields marked **manual** below cannot be obtained from `stats` and
  are recorded by the parent agent at task completion. Do not present
  manual estimates as measured values.
- Tool `failed` counts in `stats` mix intentional permission denials
  (deny rules firing as designed) with real execution errors. The two
  cannot be separated from `stats` alone; record permission denials
  observed in-session separately (manual) and never subtract a guessed
  number from the `stats` total.
- `steps` from `stats` is a project-window aggregate. It cannot be
  attributed to individual tasks, so the ledger records session counts
  per task (manual) and leaves step totals to period snapshots.
- A single 30-day comparison never proves improvement. Compare
  normalized rates (per prompt/session) plus ledger rates over at
  least 30 days or 10 recorded tasks, and look for corroboration
  across both.

## Capture procedure

```sh
opencode stats --project . --days 30 --json
```

`/harness-stats` runs the same capture and summarizes it against this
file. It is read-only: it never writes to this ledger. Ledger entries
are added only on explicit request.

## Snapshots and timing

Tool-call totals in `stats` reconcile as
**calls = succeeded + failed + unfinished**. Succeeded % below is
succeeded / calls. (Pre-implementation snapshot: 5,875 + 115 + 3 =
5,993. Step-5 snapshot: 5,815 + 115 + 1 = 5,931 — the apparent
one-call gap between calls and succeeded+failed is the single
unfinished shell call, not missing data.)

### Pre-implementation reference (Phase 0, 2026-12-11)

Source: retained shell output from the Phase 0 investigation
(`opencode stats --project . --days 30 --json`, captured 2026-12-11;
stats range 2026-11-11T15:00:00Z to 2026-12-11T14:49:21Z). That output
was truncated (`head -n 120`): aggregate totals and tokens below are
intact, but the per-tool usage tail (entries after `websearch`) was
not retained and must not be reconstructed.

| Metric | Value |
| --- | --- |
| Sessions | 27 |
| Subagent calls | 16 |
| Prompts | 193 |
| Steps | 4,962 (~25.7 / prompt) |
| Tokens input / output / reasoning | 24,941,182 / 1,024,731 / 1,316,239 |
| Tokens cache read | 950,594,220 |
| Cost | 0 (free model) |
| Tool calls succeeded / failed / unfinished | 5,875 / 115 / 3 (98.0% succeeded) |

### Implementation-period snapshot (Phase 4 step 5, 2026-12-12)

Captured during implementation **after steps 1–4 had already been
applied** (stats range 2026-11-12T15:00:00Z to
2026-12-12T06:07:14Z). This is a distinct snapshot for reference; it
is **not** a pre-implementation baseline and must not be used as one.
The full raw JSON was retained for this capture.

| Metric | Value |
| --- | --- |
| Sessions | 29 |
| Subagent calls | 16 |
| Prompts | 196 |
| Steps | 4,897 (~25.0 / prompt) |
| Tokens input / output / reasoning | 24,725,612 / 1,026,416 / 1,301,143 |
| Tokens cache read | 946,246,620 (cumulative repeated context reads) |
| Cost | 0 (free model) |
| Tool calls succeeded / failed / unfinished | 5,815 / 115 / 1 (98.0% succeeded) |

Tool failures by tool in the step-5 snapshot (per tool,
calls = succeeded + failed + unfinished; e.g. shell
2,437 + 56 + 1 = 2,494):

| Tool | Failed | Calls |
| --- | --- | --- |
| shell | 56 | 2,494 |
| edit | 38 | 1,253 |
| read | 10 | 1,368 |
| grep | 5 | 337 |
| websearch | 3 | 3 |
| webfetch | 2 | 46 |
| question | 1 | 35 |
| write / glob / execute / subagent / skill | 0 | 144 / 110 / 110 / 16 / 15 |

Caveats for these snapshots:

- The 115 failures are a mixed value (permission denials plus real
  errors); the intentional-denial share is **not recorded** for this
  retrospective window (manual) and must not be estimated.
- Sessions/prompts predate this ledger, so per-task fields (first-pass
  verification, fix iterations, review findings) are unavailable for
  the baseline window.
- Duration P50 from `stats` is per tool call (e.g. shell ~1.5s median),
  not per task.

## Task ledger (manual, prospective)

Fill one row per completed task at completion (parent agent). Scale:
`git diff --shortstat` at completion plus a one-line scope note.
Review findings: severity counts from `/review` or equivalent.
E2E defects: first-run `npm run test:e2e` failures attributable to the
change, and defects found via `/e2e-probe`.

| Date | Task | Type / scale | Model | Sessions | First verify pass | Fix iterations | Unrelated failures | Tool failure pattern | Review findings | E2E defects |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-12-12 | Harness Phase 4 steps 1–8 (agent/command unification, skills, evaluation, model cleanup) | harness / 20 files (3 tracked edited; new agent, commands, skills, docs untracked at recording) | opencode/muse-ember-1.1-free | 1 main session + 4 archived `opencode run` smoke sessions + 9 PTY-driven TUI smoke sessions (manual) | Yes — `composer verify` fully green on first full run (Pint, PHPStan x2, ESLint, typecheck, build, calendar unit 109, Pest 185) | 0 post-failure cycles (1 wording typo in the new command template fixed before verification) | None in `composer verify` | Intentional denials observed (manual): reviewer non-allowlisted `git branch`, compound `git push` probe rejected whole, `cat .env.example` policy-blocked; CLI `run` treats `/e2e-probe` as a plain prompt (expected, commands expand in the TUI) | `/review` via TUI: approve, Critical 0 / Warning 0 / Nit 2 (vendored LICENSE copy and a harness.md wording fix, both applied) | n/a (no behavior change) |
| 2026-12-15 | Boost v1→v2 upgrade, Skills adoption, Guidelines curation (Phase 2-A–2-D) | harness / 10 tracked files (1008+/587−) + untracked `.agents/skills` (33 files) and `config/boost.php` | opencode/muse-ember-1.1-free | 1 main session + 6 `opencode run` probe sessions (manual) | No — first `composer verify` was green, but a platform-php re-resolve (Symfony 8.2→7.4) was then required; re-verified green | 1 platform fix cycle after first green verify | None in `composer verify`; `composer audit` improved 166→60 advisories (0 new), remainder filed as a separate security task | Intentional denials observed (manual): Plan-mode edit blocks during Phase 2-A (boost.json migration deferred to the next phase), `cp *.env*` policy block (scratch used `APP_ENV=local` instead), `rm -rf` scratch cleanup rejected | n/a (user phase-gate reviews between 2-A/2-B/2-C/2-D instead of `/review`) | n/a (no behavior change; E2E not run) |
| 2026-12-15 | Phase 2-E final integration verification (inventory, consistency, live probes; no file changes) | harness / verification only; 0 files changed | opencode/muse-ember-1.1-free | 1 main session + 13 `opencode run` probe sessions in 2-E/2-F (manual) | Yes — `verify:php` green (Pint, PHPStan x2, Pest 185); agent/command/skill detection and 3 development-task probes passed | 0 (no code changes made or needed) | None in `verify:php`; audit advisories remain a separate task (see 2-A row) | No new tool failures observed; earlier intentional denials (Plan-mode edits, `cp *.env*`, `rm -rf`) unchanged | n/a (user phase-gate review; minor B findings recorded in the 2-E report instead) | n/a (no behavior change; JS/E2E not run) |

### Phase 2-E outcome (2026-12-15)

Conditional pass: no critical findings. Verified live in the main
tree: Boost skills (5 adopted) and hand-written skills (2) are
detected with the intended precedence; `laravel-livewire` loads for
project-specific questions and Boost skills for generic ones (3/3
generic testing-design probes loaded `testing-best-practices`
alone; the earlier project-specific test probe correctly preferred
`laravel-livewire` + `tests/AGENTS.md`, so its description was left
unchanged in Phase 2-F). Three development-task probes (Eloquent
relationship, task-modal field, overdue Feature Test) all reflected
project rules correctly. Minor items carried into Phase 2-F and
fixed there: `pint --dirty` wording in the commit/style commands
vs. the check-only gate, and tinker wording (MCP catalog has no
tinker tool; the `ask` permission rule is independent). Remaining
independent tasks: composer-audit advisories (60; 0 new from the
Boost v2 update, down from 166) and the unused `alpinejs` npm
dependency inventory. JS/E2E were not run in 2-E/F (no JS or
behavior changes).

## Comparison snapshots

Append a snapshot row after each capture; compare against the baseline
using per-prompt/per-session normalization and the ledger rates above,
not raw totals alone.

| Date | Window | Sessions | Prompts | Steps/prompt | Tool succeeded % | Failed (mixed) | Cost | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-12-11 | 30d | 27 | 193 | 25.7 | 98.0% | 115 (unfinished 3) | 0 | Pre-implementation reference (Phase 0 aggregates; per-tool tail truncated in source) |
| 2026-12-12 | 30d | 29 | 196 | 25.0 | 98.0% | 115 (unfinished 1) | 0 | Implementation-period snapshot at step 5 (after steps 1–4); not a pre-change baseline |
