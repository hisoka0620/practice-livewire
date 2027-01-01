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
| 2026-12-18 | Phase 3-A to C12 dependency security updates and CI reproducibility (Composer advisories 166→0 across A1–A5b incl. Pint formatting follow-up, npm alpinejs/axios removal, npm ci + Node 22 pin in lint workflow, reminder-test time pin, JUnit artifacts) | deps+harness / 22 files in 3 commits (712+/702−) + D-series uncommitted edits at recording | opencode/muse-ember-1.1-free (main sessions; window also includes hy4-flash-free/deepseek probe sessions) | 1 main session + Phase 2/3 `opencode run` probe sessions (manual; exact per-session count not tracked) | No — Pint 1.33 formatting failures required a follow-up formatting pass (A5b fix), and the PHPUnit update was initially blocked by the Pest 4.1.6 conflict (resolved via Pest 4.7.8 + PHPUnit 12.5.33 in A5a); thereafter gates green | 2 fix cycles (Pint formatting follow-up; Pest/PHPUnit resolver investigation) | None in final verify gates; one intermittent Pest failure in the A5b first verify (184/185, test name not captured) never recurred in later local or CI runs | Intentional denials observed (manual): `git push` denied by policy in C7 (user pushed from terminal), `cp *.env*` policy, Plan-mode edit blocks in Phase 2-A | n/a (user phase-gate reviews per sub-phase instead of `/review`) | None found (CI E2E 77 passed 2026-12-17; local calendar-actions 4/4) |
| 2026-12-30 | Phase 3-F0.1 Laravel Boost `record-rule` permission deny (PR #26, merge `d89692a`) | harness / 1 file (`opencode.jsonc`, +3 lines) | not captured | not captured | Yes — static resolution: all 10 agents deny `laravel-boost_record-rule`; 350-probe before/after showed intended changes only | 1 (edit-tool formatter reformatted the file on first write; reverted and re-applied as the intended +3 lines) | None in the resolution comparison | Intentional denials observed (manual): shell redirect-to-file probes denied as designed; formatter reformat on first edit reverted and redone minimally | n/a (phase-gated reviews) | n/a (no behavior change) |
| 2026-12-30 | Phase 3-H TaskModalTest determinism fix (PR #27, merge `723ee46`) | test / 1 file (`tests/Feature/TaskModalTest.php`, +8/-1) | not captured | not captured | Yes — single test 30/30 and file 10/10 pass locally; post-merge main CI Pest 245 passed / 910 assertions | 1 investigation-fix cycle (H1-H4) after main CI failure run 52708968659 | Pre-fix main CI failure 1 failed / 244 passed (see incident record below); post-fix main CI green with no recurrence on that run | n/a (manual) | n/a (phase-gated reviews) | Included in CI (green); no E2E changes |
| 2027-01-01 | Phase K2 R2 required-check enforcement test (scratch replica) | harness-probe / 7 scratch PRs, no production changes | not captured | not captured | Yes — scratch replica: merge rejected for failing/pending/missing required checks (405 with reason), CLEAN when both succeed | 0 | None (all attempts rejected as expected) | Merge API rejections are the intended denials here (manual) | n/a (phase-gated reviews) | Included in scratch CI runs (green paths verified) |
| 2027-01-01 | Phase K3 R6 direct-push rejection test (scratch replica) | harness-probe / scratch only | not captured | not captured | Yes — direct push to scratch main rejected (GH013); feature-branch push allowed | 0 | None | Direct-push rejection is the intended denial here (manual) | n/a (phase-gated reviews) | n/a (no behavior change) |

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

### Phase 3 outcome (2026-12-18)

Composer advisories went from 166 (pre-Phase-2 baseline) to **0**:
JWT/PKI 56 (A1), Symfony 25 newly reported during Phase 3-A and
fixed to 7.4.27 (A2), Livewire 1 (A3), PsySH 1 (A4), PHPUnit 1 via
Pest 4.7.8 + PHPUnit 12.5.33 (A5a), Pint 1 via 1.33.0 plus the
formatting follow-up it required (A5b). npm direct dependencies
`alpinejs` and `axios` were removed after proving no imports
(B1; build output unchanged, E2E smoke passed). CI reproducibility:
`npm ci` in both workflows, Node.js 22 pinned in the lint workflow
(C9, verified live in CI), reminder-test time pinned to noon, and
JUnit XML preserved as a failure-only artifact (C2). GitHub
Actions on PR #18 head `9b781f6` ran green on PHP 8.4.28 /
Node 22.23.5 / npm 10.9.9 (tests: E2E 77 passed, Pest 185/636;
linter: Pint + verify:js). Harness reviews in D2-1–D2-4 trimmed
agent/command/skill duplication without behavior changes; D2-3
found the vendored chrome-devtools-cli skill (1.16.0) equal to the
latest upstream release, so no sync was applied. This ledger
update is D2-5 itself; the statistics it records were captured
read-only in D2-6. Residual: failure-time JUnit upload is
configured but not yet exercised live, and the one-off Pest
flake from A5b remains unexplained (not reproduced since,
including in CI).

### Phase 3-F0.1/H outcome (2026-12-30)

PR #26 added one project permission rule denying the Laravel Boost
`record-rule` MCP action (`laravel-boost_record-rule`, at the
`opencode.jsonc` permissions tail). Static verification at the time
(350 probes: 10 agents x record-rule, the 8 read-only Boost tools
plus tinker, and representative shell/edit/Git/GitHub resolutions)
showed exactly the intended changes: 7 agents `allow` to `deny`
for `record-rule`, 3 agents unchanged at `deny`, no unintended
effective changes, and the resolved rule lists differ by exactly
the one inserted rule. The current `opencode.jsonc` is identical
to that verified state (see the 2026-12-30 snapshot below for its
SHA-256), so those static results carry over as static results
only; they do not re-prove runtime behavior. Runtime rejection
was never tested (the tool was not invoked), and runtime
prevention of `.ai/rules` writes is unverified. Observed on
2026-12-30: the tool listing in this client showed 8 Boost tools
without `record-rule` (9 were listed before the deny) —
consistent with the deny filtering exposure, not proof of
call-time rejection. Residual risks: a later agent-level allow
would override the project tail deny; new or renamed Boost write
tools are not covered; OpenCode/Boost upgrades require
re-verification (see the harness.md checklist).

### Incident record: TaskModalTest main-CI failure (2026-12-30)

- Failure: post-merge main CI run 52708968659 — Pest 244 passed /
  1 failed (908 assertions). `Tests\Feature\TaskModalTest`,
  "resets reminder state when only the all-day flag changes":
  `is_all_day` stayed `false` (line 115).
- Investigation (Phases H2/H3): factory `description` values
  exceed the form `max:255` rule in 12/1000 samples (title:
  0/1000 over `max:100`); the real validator rejects an
  over-limit sample on `description`; a validation failure
  aborts `update()`, leaving the DB unchanged — matching the
  observed assertion. Single-test 30/30 and file-wide 10/10
  local runs passed; actual factory inputs from the failing run
  were not captured.
- Judgment: **B — strong circumstantial evidence. The past
  failure root cause is not established.** Do not cite this
  incident as proof that the overflow caused that specific run,
  that recurrence is now impossible, or that all factory inputs
  across the suite have been audited (audit scope was the
  TaskModal/TaskForm paths).
- Fix: PR #27 (`ab99624`) pinned `title`/`description` in three
  form-save tests in `tests/Feature/TaskModalTest.php` only; no
  factory, application, or assertion changes.
- Aftermath: post-merge main CI run 52757249760 on merge commit
  `723ee46` passed (Pest 245 passed / 910 assertions, previously
  failing test green) under the same environment (PHP 8.5.14,
  ubuntu-26.04). Consistent with the fix removing the mechanism
  for the pinned tests; not a proof of the original cause.

### Isolated runtime-boundary experiment: record-rule (2026-12-31)

- Purpose: observe whether the project deny on
  `laravel-boost_record-rule` affects the tool at runtime,
  without invoking it in this repository.
- Environment: two isolated copies of this project in a
  temporary directory outside the repository (real copies, no
  symlinks into the repository; each copy had its own `.env`
  created from `.env.example` and its own copy-local SQLite).
  Isolation is logical, not OS-level: same host and user, but
  each copy loaded only its own `opencode.jsonc` (the global
  configuration carries no permissions or policies) and the
  real repository stayed unchanged throughout. OpenCode
  v2.7.0, Laravel Boost v2.11.1, Laravel v12.77.0.
- Arms: Control A = copy with only the deny comment+rule
  removed (100 permissions, `opencode.jsonc` SHA-256
  `b772a3060f4cfe430985a7fcfb72fda12fa38c26033c47d18514b2625e6cef5c`).
  Treatment B = byte-identical copy (101 permissions,
  `5cd6e394753df2e8e84f3229f92ab215d7748543b1ca0ba72b8056d9c9244fc8`,
  the same as this repository; the action resolves to `deny`
  for all 10 agents). The only difference between the arms was
  that deny.
- Catalog observation: Control A listed 9 Boost tools
  including `record-rule`; Treatment B listed 8 read-only
  tools without it. The only catalog difference was
  `record-rule`.
- Invocation observation: Treatment B only. One attempt
  through the regular execute interface returned
  `Error: Unknown tool 'laravel-boost.record-rule'.` with no
  explicit permission-denial wording. Control A was never
  invoked. No `.ai/` directory was created in either copy,
  and no other side effects were observed within the recorded
  scope. (Not a direct MCP invocation, and not a claim of no
  side effects anywhere.)
- Read-only preservation: Treatment B still listed all 8
  read-only tools, and one `database-connections` call in the
  copy returned its copy-local connection list normally.
- Hypothesis judgments: H1 (catalog non-exposure under the
  deny) PASS; H2 (explicit call-time permission denial)
  UNVERIFIABLE — not observed. The regular
  interface did not expose the tool, so call-time permission
  behavior could not be observed through that interface;
  H3 (not accepted, no `.ai/` created) PASS; H4 (read-only
  tools preserved) PASS.
- Evidence record: four short output files were retained
  outside the repository during the experiment (not part of
  this repository; sizes and SHA-256 recorded at audit on
  2026-12-31): `control-run.txt` (435 B,
  `d48a7a43004d7ca0e8579f304b058c393e8c40c71b3c3450c666dc433d2fc6b1`),
  `treatment-catalog-run.txt` (370 B,
  `650b06537cf52adc6cda583917243aa4b7cfe5d2648a41385de4aa1efed9e193`),
  `treatment-call-run.txt` (145 B,
  `fcdcd7e5d5612db9dbf0fee3fa45f68cd70b9bd2fa3ffb5a7b728129315b591c`),
  `treatment-readspot-run.txt` (134 B,
  `1e0f63eff7bf965a4ac6fd55cbe021dd2ae060dfd031e0b8c43298a6b1cd2f84`).
- Evidence limitations: the retained files hold each
  session final response only. Boot sources, config load
  paths, and `base_path()` were verified live in the
  experiment but their raw logs were not retained; exact
  call counts and the control-arm non-invocation rest on the
  experiment report. Internal permission-processing order
  remains unknown, other interfaces are unverified, and the
  four files alone do not fully reproduce the experiment.
  The copies and evidence live outside this repository;
  their later disposal does not change this record.
- RR-01 recommendation (Phase 3-J3 audit): downgrade P1 to
  P3. The effective boundary in the current client is
  catalog non-exposure, directly observed in the A/B
  comparison; H2 stays UNVERIFIABLE and the risk is not
  closed. Re-elevate to P2/P1 if a future catalog check
  shows `record-rule` exposed under the deny, the action is
  renamed, a later allow is added, read-only tools go
  missing, or an OpenCode/Boost upgrade changes exposure or
  resolution behavior.
- Regression checks on OpenCode/Boost updates (no direct
  invocation in this repository): all agents still resolve
  `laravel-boost_record-rule` to `deny`; no later allow
  overrides it; `record-rule` stays unlisted under the deny
  while the 8 read-only tools remain; no new or renamed
  write-capable Boost tools appeared; the action name is
  unchanged. Re-run an isolated experiment only if these
  checks fail.

### Residual-risk register (Phase 3-F, as of 2026-12-30)

- **R2 (required-check merge blocking): measured PASS on a
  scratch replica (2026-12-31); production ruleset not directly
  rejection-tested.** Cases (each on its own branch/PR from the
  same scratch base, merge attempted once per case via the Merge
  API with the head SHA pinned): R2-A ci failure — rejected
  (HTTP 405, `Required status check "ci" is failing`); R2-B
  quality failure — rejected (405, quality failing); R2-C ci
  pending — rejected (405, ci in progress); R2-D quality pending
  — rejected (405, quality in progress); R2-E ci missing (no
  check run or status for the context on the head SHA) —
  rejected (405, `Required status check "ci" is expected`);
  R2-F quality missing — rejected (405, quality expected);
  R2-G both success — mergeable CLEAN, no merge attempted.
  R2-H (same context name from a different integration) was not
  tested: UNVERIFIED. Overall: main cases measured PASS, part
  unverified. Evidence: k2-*-merge-attempt.txt files recorded
  outside the repository (see Phase K2 record below).
- **R3 (no-space redirects): unverified.** The no-space
  spellings (`>file`, `2>file`) have not been probed (Phase 3-F
  residual R3), and their runtime safety is unproven. For the
  spaced forms, harness.md records an isolated verification
  for a read command redirected to a file, but neither the
  exact command nor its raw output is retained in the
  documents, so that record is treated here as a prior record
  rather than re-verified evidence. Design mitigations (not
  runtime proof): the spaced forms are denied by rule for the
  built-in agents and Plan, Build falls back to `ask` for
  unlisted shapes, and subagents default to shell `deny`.
  Probe only in an isolated scratch repo; priority P2.
- **R4 (background subagent `ask` handling): mechanism
  unverified.** An ask-resolved command was observed executing
  in a background child (see harness.md "Background subagents
  and `ask`"), but whether the client auto-approved or a human
  did in the parent UI could not be determined. Verification
  would need client-side instrumentation to attribute the
  approval, which is not available here; the design already
  assumes the worst case (subagent shell defaults to `deny`,
  so `ask` is never the only barrier). Priority P3: revisit
  only if a future client change alters the observed
  background behavior.
- **R6 (direct push to main): measured PASS on a scratch
  replica (2027-01-01); production main not push-tested.**
  Cases: R6-A direct push to the scratch `main` (dedicated
  local branch, `HEAD:refs/heads/main`, one attempt) —
  rejected (GH013: `Changes must be made through a pull
  request` and `2 of 2 required status checks are expected`);
  R6-C ordinary feature-branch push — succeeded; R6-B --
  CONFIG VERIFIED / Runtime UNVERIFIABLE (no bypass actors are
  registered, which proves only that no explicit bypass is
  configured, not that no implicit exception exists);
  R6-D — mergeable state confirmed in the scratch replica
  (K2 R2-G) and, as reference only, actual merges on this
  production repository. Keep the replica result and the
  production track record distinct. Evidence:
  k3-r6a-push-attempt.txt recorded outside the repository.

### Verification snapshot (2026-12-30 audit)

Point-in-time record, not a standing guarantee: OpenCode v2.7.0;
`opencode.jsonc` 101 permissions / 20 policies, SHA-256
`5cd6e394753df2e8e84f3229f92ab215d7748543b1ca0ba72b8056d9c9244fc8`;
10 resolved agents; laravel-boost connected with `record-rule`
denied and read-only tools unaffected; playwright/stitch
disabled; saved always approvals 0; `main` = `origin/main` =
`723ee46dbcd170bb17e86cda54f1162c5e3fa816`; working tree clean.
No new `opencode stats` snapshot was captured for this entry
(`not captured`).

## Comparison snapshots

Append a snapshot row after each capture; compare against the baseline
using per-prompt/per-session normalization and the ledger rates above,
not raw totals alone.

| Date | Window | Sessions | Prompts | Steps/prompt | Tool succeeded % | Failed (mixed) | Cost | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-12-11 | 30d | 27 | 193 | 25.7 | 98.0% | 115 (unfinished 3) | 0 | Pre-implementation reference (Phase 0 aggregates; per-tool tail truncated in source) |
| 2026-12-12 | 30d | 29 | 196 | 25.0 | 98.0% | 115 (unfinished 1) | 0 | Implementation-period snapshot at step 5 (after steps 1–4); not a pre-change baseline |
| 2026-12-18 | 30d | 47 | 224 | 20.3 | 97.8% | 121 (unfinished 1) | 0 | Window 2026-11-18T15:00Z–2026-12-17T15:33Z; probe sessions inflate session count and dilute steps/prompt; model churn (hy4-flash-free majority) — compare normalized only, windows overlap baseline/step-5 |

Caveats for the 2026-12-18 snapshot: (a) many short `opencode run`
probe sessions from Phases 2–3 inflate the session count (47) and
dilute steps/prompt — do not read 47 as normal development
sessions; (b) the model mix changed mid-window (hy4-flash-free
2,585 steps, muse-ember family 1,010, deepseek-v4.1-flash-free
family 944) versus the single-model baseline, so step/token
deltas are not attributable to harness changes alone; (c) the
30-day windows overlap heavily with baseline/step-5 — not
independent periods; (d) failed counts mix intentional permission
denials with real errors and cannot be separated from stats
alone; (e) per-agent/per-skill load counts, per-task pass rates,
and flake quality are not in stats and remain ledger/manual items.
