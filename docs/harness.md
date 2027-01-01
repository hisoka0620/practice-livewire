# Harness Notes — OpenCode

Why the project harness (`opencode.jsonc`, `.opencode/agents/`,
`.opencode/commands/`, `.opencode/skills/`, composer scripts, git hooks)
is shaped the way it is, and what to do when it bites.
The root `AGENTS.md` stays a short map; UI verification procedure lives in
`resources/views/AGENTS.md` ("UI検証") and is not repeated here.

## Verification entry points

| Command | Runs | Used by |
| --- | --- | --- |
| `composer verify` | Pint `--test`, PHPStan ×2, ESLint, typecheck, build, calendar unit, Pest | local gate, `/verify`, `/commit` |
| `composer verify:php` | Pint `--test`, PHPStan ×2, Pest | tests workflow (last step) |
| `composer verify:js` | ESLint, typecheck, build, calendar unit | lint + tests workflows |
| `composer analyse` / `analyse:tests` | PHPStan level 5, app scope / Pest config scope | inside `verify:php` |
| `npm run test:e2e` | Playwright (Chromium, port 8017) | tests workflow, on failure `/e2e-probe` |

- CI calls the same split scripts, so local and CI gates cannot drift.
  The lint workflow additionally runs Pint check-only on its own; the test
  workflow runs `verify:js` before E2E/Pest so built assets exist.
- On a fresh clone without `public/build/`, Pest can fail on the missing
  Vite manifest. Run `composer verify` (build before Pest) or
  `composer verify:js` before `verify:php`.
- Extra arguments to `composer verify` are appended to the last step
  (Pest), so `/verify tests/Feature/Livewire/TaskListTest.php` narrows
  only the test run.
- Pint in verification is always `--test` (check-only). Rewriting stays
  explicit: `vendor/bin/pint --dirty` (`/style`) or the auto-formatter.
- `pint.json` enables `Pint/laravel_blade`, so the same Pint `--test`
  step also checks Blade files (via Prettier) in `verify`, `verify:php`,
  the pre-commit hook (staged `*.blade.php` matches the hook's `*.php`
  pathspec), and CI. Blade formatting requires Node.js and the Prettier
  devDependencies, so run `npm ci` before `verify:php` even for
  PHP-only changes; when they are missing Pint aborts (fail-closed,
  never skips). Project-level Prettier config is not read by Pint's
  Blade pipeline.
- Local and CI both run PHP 8.5.x (local 8.5.2; CI resolves the latest
  8.5.x patch), with Node 22 in the workflows. CI remains the final
  gate; write PHP 8.2-compatible application code regardless (the
  `^8.2` Composer requirement is the application floor, while the
  current dev toolchain itself requires PHP 8.3+).

## Agent and command definitions

- Agent and command definitions live in Markdown files, one per
  definition: `.opencode/agents/<id>.md` (frontmatter `description` /
  `mode` / `model` / `permissions`, body = system prompt) and
  `.opencode/commands/<name>.md` (frontmatter `description` / `agent` /
  `subagent` / `model`, body = prompt template). `opencode.jsonc` holds
  machine configuration (formatter, watcher, compaction, MCP,
  permissions, policies) plus permission-only `agents` entries for
  the built-in `build` / `plan` / `general` / `explore` agents;
  there is no `commands` block. Do not add full agent definitions
  (prompt, description, mode) to `opencode.jsonc`: Markdown files
  remain the definitions for subagents, and a second definition in
  JSONC would create two sources of truth. Agent permission rules
  append after the project rules, so they can affect the final
  resolution (see below).
- Subagent delegation for `/review`, `/ui-check`, and `/e2e-probe` is
  declared in the command frontmatter (`agent` + `subagent: true`),
  not in the template body.
- `/e2e-probe` investigation steps live in
  `.opencode/agents/e2e-prober.md`; the command template only carries
  the request and the prerequisite. Disconnecting Playwright via
  `/mcps` after an investigation is the parent session's job — a child
  session cannot disconnect the parent's MCP servers.
- Read-only subagents are enforced by permissions in their frontmatter
  (see Permissions rationale), never by prompt text alone.
- `/harness-stats` is read-only: it summarizes `opencode stats`
  against `docs/harness-evaluation.md` and never writes to the ledger.
  Ledger entries are added only on explicit request.

## Harness evaluation

- Measurement base is `opencode stats --project . --json`; the ledger,
  baseline snapshot, metrics caveats, and comparison procedure live in
  `docs/harness-evaluation.md`. Tool `failed` counts mix intentional
  permission denials with real errors and cannot be separated from
  stats alone — record denials observed in-session separately.

## Permissions rationale (`opencode.jsonc`)

Mechanics that shaped the rules (OpenCode V2): rules are ordered, the last
match wins, global rules load before agent rules, saved "always" approvals
never override a `deny`, and if no rule matches the effect is `ask`.

- **External paths ask.** V2 allows `external_directory` by default; the
  project restores the V1-style prompt. Narrower allows for trusted
  reference directories can be appended after that rule.
- **Secrets deny on read and edit.** `*.env` / `*.env.*` are denied for
  both actions, with `*.env.example` allowed after them. Shell access
  mentioning `.env` or `auth.json` asks (a deny would false-positive on
  `.env.example` handling).
- **Generated output is not editable**: `vendor/**`, `node_modules/**`,
  `public/build/**`, `storage/**`, `*.sqlite`, and `.git/**` deny on edit.
  `.githooks/**` denies outright (change hooks from a terminal); CI
  workflow files ask, since they deserve a glance before changing.
- **Shell asks by default**, with a narrow allowlist for verification and
  read-only git inspection. The built-in scanner splits compound commands
  (`&&`, `;`, pipes) into subcommands and applies the rules to every one:
  any `deny` denies the whole command, any `ask` prompts for it. Verified
  live: appending a tail-denied command to an allowed one rejects the
  whole compound command; appending an `ask` command such as a normal
  `git push` prompts for the whole command instead. Unanalyzable input
  (`eval`, malformed syntax) fails with a
  scanner error while any deny rule exists — simplify the command instead
  of working around it. Directory inference from command text is
  best-effort, which is why the allowlist stays narrow.
- **Residual risk accepted**: allowed `git log`/`git diff` patterns can
  carry options that write files (e.g. `--output`), and commands like
  `find -exec` are outside the allowlist (they ask). The allowlist is a
  friction reducer for known-safe commands, not a sandbox; `shell` runs
  with the user's authority.
- **Shell can still write files.** `edit` deny rules apply to the
  edit/write/patch tools only. Shell commands that modify files in place
  (`sed -i`, `tee`, `>` redirects, `cp`, ...) are governed by the shell
  rules (`ask` by default for the main agent), not by edit denies; a
  client that auto-resolves `ask`, or a saved "always" approval matching
  the command prefix, can let them through. Subagents are protected by
  their shell-default-deny except for their allowlisted commands. Treat
  shell as running with the user's authority: local permissions are a
  sensor, and the final guarantees are CI verification on every push/PR
  plus the `Protect main branch` ruleset (PRs only, and the `ci`/`quality`
  GitHub Actions checks must succeed before merging to `main`), not local
  rules. In short: hooks detect early locally, GitHub Actions verifies,
  and the ruleset enforces the merge requirement.
- **Allowlisted commands do not approve their targets.** Shell allows
  match command names/prefixes only (`composer verify*`, `npm run build`,
  ...); what those commands execute is defined by project files, so
  `scripts/**` and the config surfaces (`opencode.jsonc`, `.opencode/**`,
  `composer.json`, `package.json`, `phpstan*.neon`, `pint.json`,
  `eslint.config.js`, `tsconfig*.json`, `playwright.config.ts`) are
  `ask` on edit. An approved edit can still change what an allowlisted
  command runs; the final guarantees remain CI on every push/PR and
  branch protection.
- The `emulate` allow is narrowed only to requiring `--viewport`; other
  flags mixed into the same call are not excluded.
- **Policies placement and nature.** The `policies` block lives in this
  repository's `opencode.jsonc`, so it is project configuration (rank 5 of
  6): statements from broader config — global `~/.config/opencode/`,
  system, managed preferences, or a connected Console workspace — are
  evaluated later and can lift these denies with an `allow`. On a machine
  with no global `opencode.json(c)` the project policies fully apply;
  after changing global OpenCode config, re-check that shell access to
  `.env` files is still blocked by policy.
- **The policy enumeration is a speed bump, not exhaustive.** `tool.use`
  statements deny shell reads/writes whose command string mentions
  `.env` for an enumerated command set (cat/head/tail/grep/less/rg/more/
  cut/strings/od/xxd/source/`.`/sed/awk/cp/mv/tee/xargs/sort, with no
  `.env.example` exception: shell reads of the example file via these
  commands are blocked too — use the read/grep tools for it).
  Interpreters
  (`python3`, `php -r`, `node -e`), directory-wide searches (`grep -r .`)
  and other unlisted tools bypass the pattern matching entirely.
  Likewise `php artisan config:show` is only `ask` in permissions: an
  approved or auto-resolved run prints env-derived values such as
  `app.key`. Do not print config values into logs or reports.
- **CLI arguments can escape `external_directory`.** The ask rule relies
  on best-effort directory inference from command text. A CLI flag value
  such as chrome-devtools' `--filePath /outside/the/repo/shot.png` was
  not stopped in live `/ui-check` runs (nor prompted, from the child's
  view): the write happened outside the repository without an
  `external_directory` decision being observed. Do not rely on that rule
  to confine paths that only appear inside tool arguments.
- **Tail denies** (last, so nothing reopens them): force-push forms
  (`git push --force*` / `-f` forms), `migrate:fresh/reset`, `db:wipe`,
  `git reset --hard`, `rm -rf`, `sudo`, plus hook tampering —
  `*--no-verify*`, leading `git commit -n`, and
  `git -c ...core.hooksPath` / `git config ...core.hooksPath`.
  Normal `git push` is `ask` in the global rules above the tail: the
  interactive operator approves each push (a saved always-approval can
  auto-approve future pushes — that choice belongs to the operator).
  Subagents keep `git push *` deny in their own tail re-assertions
  because background `ask` can be auto-resolved (see below).
  `git commit *-n *` general position is only `ask`: as a substring it
  also matches commit messages such as `-m "see -n flag"`, so denying it
  would false-positive; the unambiguous leading-flag form is denied.
- **MCP tail denies** sit at the very end of the same `permissions`
  array (Stitch write tools, `playwright_*`, and
  `laravel-boost_record-rule`). They are MCP action rules, not shell
  rules; see MCP posture below.
- **Agent-append trap**: because agent rules are appended after global
  rules, a broad agent `shell * ask` would downgrade the global tail
  denies to asks for that agent. The `reviewer` therefore re-asserts the
  critical denies after its allows — including `git push *` deny, which
  must stay denied for subagents even though the main agent's normal
  push now only asks. Keep this pattern for new subagents that declare
  shell rules.
- **Read-only subagents are enforced by permissions, not prompts.** The
  `edit` deny removes the tool entirely (confirmed: the reviewer session
  has no edit tool), pint is allowlisted only with `--test`, and every
  subagent (`reviewer`, `ui-reviewer`, `e2e-prober`) defaults shell to
  `deny` with only its task-specific commands allowed — `ask` is not used
  for subagent shell because some clients auto-resolve it in background
  sessions. Each subagent's rule array also ends with `deny` rules
  (re-asserted tail denies, then subagent/edit denies).

### Agent permission boundaries (Phase 3)

Agent-specific rules live in the `agents.<id>.permissions` entries of
`opencode.jsonc`: shared project rules load first, agent rules append
after them, and the last matching rule wins. These entries only add
rules; they do not replace a built-in agent's prompt, description, or
mode (verified with `opencode debug agents`). A Markdown agent file
with the same ID would replace the system prompt body, which is why
the JSONC form was chosen for `plan` / `general` / `explore`: their
built-in roles stay intact while only permission rules are appended.

**Build — three layers.** This is a responsibility-level summary, not
an exhaustive per-command inventory:

- `allow` — routine reads, verification, and shape-limited development
  operations (below). `allow` does not mean read-only: a limited fetch
  updates remote-tracking refs, builds write artifacts, and dev servers
  start processes.
- `ask` — normal Git writes and publications: `git add`, `git commit`,
  ordinary `git push` (including `--delete`), branch creation and
  switching, `git stash`, `git merge`, `git rebase`, most `git reset`
  forms, `gh pr create`, `gh pr ready`, and `gh api` (reads and writes
  cannot be separated by pattern, see below).
- `deny` — force-push forms, `git reset --hard`, `--no-verify`,
  hooksPath tampering, leading `git commit -n` forms, PR merge / close /
  reopen / edit / review / comment, `gh repo edit`, and shell output
  redirections.

Some operations with destructive potential remain `ask` rather than
`deny` in the current resolution — for example `git switch -C`,
`git checkout -f`, `git clean -fd`, `git commit --amend`, and
`git push --delete`. Their control is the approval prompt, so the
_ask_ caveats below apply. Do not describe them as denied.

Shape-limited Build allows worth noting:

- Branch reads are exact forms only (`git branch --list`,
  `git branch -v`, `git branch -vv`). An earlier `git branch -v *` /
  `-vv *` allow was removed after isolated testing showed that `-v`
  combines with write actions: `git branch -v -D <branch>` deleted,
  `git branch -v <name>` created, and `git branch -v -m` renamed in a
  scratch repository. `git branch --show-current` remains `ask`.
- `git switch -c * origin/main` was likewise removed. The wildcard
  matched force-flag variants (`-c -f`, `-c --force`, `-c -C`) as well
  as the intended creation form; Git itself rejected those variants in
  isolated testing (reference/usage errors, no overwrite) and a plain
  `-C` reset form was already `ask`, but a wildcard pattern cannot
  express "exactly one branch-name token", so creation stays `ask`
  rather than relying on Git's rejection.
- Fetch allows are three exact `main`-only forms (the `--no-tags`
  refspec form, the plain refspec form, and bare `git fetch origin
  main`). Any other fetch (`--all`, `--prune`, other refspecs) remains
  `ask`.
- Dev starts are bare exact forms only (`npm run dev`,
  `composer run dev`, `php artisan serve`); added arguments ask.
- GitHub read allows (`gh pr view` / `checks` / `list`,
  `gh run view` / `list`, `gh repo view`, `gh issue view` / `list`) cover
  `--json` / `--jq` style
  reads, but also match `--web` (opens a browser) where the subcommand
  offers it and `--watch` on `pr checks` (long-running polling). No
  GitHub-writing option was confirmed for these subcommands; the
  wildcard is not claimed safe in general.

**Plan.** Plan investigates and plans; it does not implement. Its
`edit` deny is re-asserted as the last edit rule so the project's
per-file `ask` rules cannot reopen configuration files, with the one
documented exception after it: `~/.opencode/plan/*` stays allowed
(the built-in exception, verified with the absolute path it resolves
to; an actual Plan session saving a plan was not exercised in this
phase). Shell writes are denied (Git add / commit / push / fetch /
switch / checkout / branch writes / merge / rebase / reset / stash /
restore / cherry-pick / revert / tag / config, all `gh` writes,
package installs, `migrate*`, `db:seed`, queue workers, dev servers,
`sed -i`, `perl -i`, and redirections), while reads and static checks
(`composer analyse`, `pint --test`, ESLint, typecheck) stay allowed.
Heavier verification (`composer verify`, Pest, `npm run build`,
`artisan test`) is demoted to `ask`. Two residuals remain in the
current resolution: `git clean` is still `ask` for Plan, and
argument-bearing dev-server forms fall back to `ask` rather than the
bare-form `deny`. Plan may still launch subagents as before.

**general / explore.** Both keep their built-in prompts and
descriptions; only permission rules were appended. `general` is for
cross-cutting investigation and analysis (multiple files/layers,
options comparison, reporting back to Build): shell defaults to
`deny` with a read-only allowlist (git reads in exact/argument forms,
gh reads, `ls`), `edit` is denied, and launching subagents is denied.
Verification and build commands are therefore denied (they belong to
Build). `explore` is for codebase search only (grep / glob / read
tools plus a minimal shell read allowlist); it has no gh access,
runs no tests or builds, and cannot edit or launch subagents. In
both cases the shell deny is the boundary — the prompt text alone
would not be. MCP tools are not governed by the shell rules; they
are controlled per tool by MCP action permissions instead
(`laravel-boost_tinker` stays `ask` project-wide, and
`laravel-boost_record-rule` is denied — see MCP posture below).
The shell deny above is not claimed to cover MCP calls.

**GitHub boundary.** Build may create a PR after human approval
(`ask`), but merge integration stays human: `gh pr merge` is `deny`
for Build in every form (squash, rebase, `--auto`, `--admin`,
`--delete-branch` alike), as are PR close / reopen / edit / review /
comment and `gh repo edit`. Humans merge from GitHub UI or a normal
terminal; that path is outside OpenCode permissions. The deny rule
does not depend on enumerating dangerous flags — the whole subcommand
is closed. `gh api` stays `ask`: patterns cannot distinguish GET from
POST/PATCH/PUT/DELETE (nor `-f` / `-F` / `--input` method changes),
so neither allow nor deny is honest for it; API writes therefore
rely on the approval prompt plus operational restraint.

Ruleset and permissions are separate layers. The `Protect main
branch` ruleset (ID `29106071`) requires `ci` / `quality` and, by
configuration, a PR (`pull_request` rule) for the default branch.
Direct pushes to `main` are prohibited **as an operational rule**
(work integrates through PRs); the required-checks rule alone is not
the reason. Successful-path behavior is proven (PRs #22–#24: checks
recognized on the exact head SHA, pending showing `BLOCKED`, then
`CLEAN` after success, and post-merge push CI green). On
2026-12-31, the same ruleset settings reproduced on an isolated
scratch repository rejected merges for failing, pending, and
missing required checks (HTTP 405 with the required-check reason),
and on 2027-01-01 a direct push to the scratch `main` was rejected
also. Those are scratch-environment measurements under identical
settings, not experiments on this repository; the production
ruleset itself has not been rejection-tested. Level C for this
repository therefore remains unverified by direct experiment
here and must not be described as confirmed.
The ruleset also does not make OpenCode permissions redundant:
merge methods permitted in settings (merge commit, squash, rebase)
remain a human policy choice, with merge commit as the standard.

**Saved approvals and `--auto`.** As of the Phase 3-C1 inventory
(2026-12-29), this project had zero saved `always` approvals,
checked through the supported API (`GET /api/permission/saved`);
that is a point-in-time measurement, not a permanent state. Saved
approvals are durable project-scoped `allow` rules that never
override a `deny`, so a future broad grant (for example for
`git push *`) would silently widen the boundary above. Do not grant
`always` approvals for write or publication commands; if one is ever
needed, re-inventory first and record why. `--auto` (auto-approve
everything not explicitly denied) must not be used for this project:
it collapses every `ask` above into an approval, and no permission
rule can express that prohibition — it is an operational rule about
how OpenCode is launched, distinct from `gh pr merge --auto` (the
GitHub-side merge flag, also not to be used). If `--auto` is ever
considered, it needs its own isolated verification and explicit
approval first. Relatedly, `ask` is only as strong as the client
handling it: a non-interactive `opencode run` was measured to
auto-reject `ask` requests, while `ask` handling for background
subagents inside an interactive TUI session could not be fully
determined. Never treat `ask` as a guarantee of human approval.

**Residual risks.** The shell scanner splits compound commands and
checks every part, and redirection-carrying forms are now denied for
the built-in agents and Plan (verified in isolation for a read
command redirected to a file; `2>&1` forms remain allowed for Build),
but patterns cannot express argument types, cannot cover every
redirection spelling, and do not police interpreters
(`python3 -c`, `php -r`, pipeline stages) beyond the surrounding
`ask` / `deny` defaults. Shell permission is not a sandbox and runs
with the user's authority. Several destructive-capable forms remain
`ask` by design (see above) and rely on the prompt. Ruleset
enforcement and OpenCode permissions answer different questions —
GitHub-side merge gating versus agent-side execution gating — and
neither substitutes for the other. The no-space redirection forms
(`>file`, `2>file`) have not been probed; their permission
resolution remains unverified (Phase 3-F residual R3). Any future
probe must use an isolated scratch repository, never this tree.

**Changing permissions later.** Before adding any `allow`, work
through this checklist: define the responsibility the operation
belongs to; identify the exact command shapes actually needed;
prefer exact forms over trailing wildcards; enumerate dangerous
variants (extra flags, combined short flags, option-order changes,
redirections, compound commands) and evaluate them by resolution,
not by assumption; check the Git/CLI semantics of those variants in
a scratch repository where needed; confirm the change does not
reopen a `deny` for a different agent; run `opencode debug agents`
and compare per-agent results before/after; and record the rationale
here. Keep changes project-local — do not widen anything through
global configuration, and do not pin model IDs as part of a
permission change.
- For MCP servers: compare the tool catalog before and after any
  server update (new, renamed, or removed tools), confirm each
  write-capable tool still resolves to its intended deny/ask, and
  re-run the `debug agents` before/after comparison for MCP
  actions.
- After OpenCode upgrades, re-verify that resolution order and
  effects are unchanged for the tail denies and MCP action rules.
### Background subagents and `ask` (observed)

Probed live with the `reviewer`: an allowlist-external shell command
(`ls docs`, resolved as `ask`) executed and the child completed normally —
no prompt or error was visible to the child, and it did not block
indefinitely. From inside this environment it is not distinguishable
whether the client auto-approved the ask or a human approved it in the
parent UI; non-interactive clients decide how to handle approval
requests. Practical consequence: **do not rely on `ask` to restrain
background subagents** — that is why subagent shell defaults to `deny`
above. `deny` rules, by contrast, blocked hard in every probe,
including when hidden behind `&&` in a compound command.

## Git hooks (`.githooks/`)

A tracked, dependency-free pre-commit gate: Pint `--test` on staged PHP
and Blade files (see `pint.json`) plus `composer analyse`; ESLint on
staged JS/TS plus typecheck when TS changes. Pest is intentionally
excluded (covered by `composer verify`
and CI). Bash 3.2 compatible (no `mapfile`); the file is recorded in git
with mode `100755`.

- **Disabled on a fresh clone until enabled.** `composer install` /
  `composer update` run `scripts/enable-git-hooks.php` (post-install-cmd /
  post-update-cmd), which sets `core.hooksPath` to `.githooks` and never
  fails the install (missing git or non-work-tree → skip with a warning).
  Installs with `--no-scripts` (as in the lint workflow) skip it. Manual
  equivalent in a terminal: `git config core.hooksPath .githooks`, or
  `composer hooks:enable`. Agent shell permission denies direct
  `git config ...core.hooksPath`; the composer script is the sanctioned
  path.
- **Terminal bypass cannot be prevented.** `--no-verify`, unsetting
  `core.hooksPath`, or a sandboxed environment all bypass the hook from a
  terminal. The permission denies only stop the agent from doing so.
  Treat the hook as a fast local sensor, never a security boundary.
- **CI is the final gate.** Both workflows run the verify scripts above,
  so a bypassed local hook still faces the full check before merge. The
  `ci` and `quality` checks are required by the `Protect main branch`
  ruleset, so `main` cannot be updated until they pass (registration
  verified at the settings level; merge blocking was not exercised with a
  disposable PR in this phase).
- **Partial staging limitation.** The hook inspects staged paths but the
  tools read working-tree files, so unstaged hunks of a partially staged
  file are included in the check. Deleted files are excluded and renames
  are included at their new path (`--diff-filter=ACMR`), so a rename-only
  commit cannot bypass the gate. Type changes (`T`, e.g. a file replaced
  by a symlink) stay excluded: there is no edited source text to lint at
  the path, and `composer verify`/CI cover the whole tree regardless.
  For exactness, run `composer verify`.
- **Measured cost**: 2026-12-10, one staged PHP file — Pint `--test` +
  PHPStan (warm cache) completed in ~4.9s total; a probe file with a
  PHPStan type error correctly exited 1. At this scale `analyse` stays
  in pre-commit; revisit splitting it to pre-push only if runtime grows.
- **No conflicts found**: `.git/hooks/` contained only samples and
  `core.hooksPath` was unset. `.cursor/hooks/` is a Cursor IDE listener
  (different event namespace) and coexists unchanged.

## Branch lifecycle

Branches are short-lived: branch from the latest `origin/main`, integrate
through a PR to `main` with a merge commit, then retire the branch locally
and remotely. This section is the operational standard proven by PRs #22
and #23 and the Phase 2 retirement work; exceptions are listed separately
at the end and are not part of the normal flow.

### Standard flow

1. Confirm the working tree and worktree state (clean, one worktree unless
   parallel work is intended).
2. Limited-fetch `origin/main` only:
   `git fetch --no-tags origin refs/heads/main:refs/remotes/origin/main`.
3. Create a short-lived branch from `origin/main` (see naming below).
4. Develop in logical units; verify locally and commit per unit
   (Conventional Commits, see `AGENTS.md`).
5. After human approval, publish with a normal push
   (`git push -u origin <branch>`).
6. Open a normal (non-draft) PR targeting `main`.
7. Confirm the required `ci` and `quality` checks succeed and
   `mergeStateStatus` is `CLEAN`. Do not merge while checks are pending.
8. Merge with a merge commit on the human's explicit decision.
9. Confirm GitHub `main` is the merge commit and post-merge push-event CI
   succeeds.
10. Fast-forward local `main` to `origin/main` (see synchronization below).
11. Retire the local branch after the retirement checks below.
12. Retire the remote branch after a fresh SHA re-check.

### Branch creation and naming

- Base every branch on the latest `origin/main`:
  `git switch -c <type>/<kebab-case> origin/main`.
- Prefixes mirror commit types: `feat/` `fix/` `docs/` `refactor/`
  `test/` `chore/` `ci/` `style/`.
- One branch, one purpose. Keep branches short-lived; split large work
  into sequential short-lived branches instead of one long-lived branch.
- Do not reintroduce a long-lived `develop` branch. Reintroducing one
  (for example for a release or stabilization line) needs a separate
  design decision and approval.

### Pull requests and merging

- Base is `main` unless an exception is explicitly approved. Before
  opening the PR, verify locally and review the committed diff; the PR
  body states purpose, scope, and validation results.
- Required checks are `ci` and `quality`. Both must succeed and
  `mergeStateStatus` must be `CLEAN` before merging. Pending checks block
  merging; `missing` / `expected` checks mean the check name, App, SHA, or
  workflow trigger condition is inconsistent and must be investigated
  before merging.
- On failure, identify the failing step from the log and fix it with a
  follow-up commit, then re-verify. Do not bypass a failing gate to merge.
- Merge commits are the operational standard:
  `gh pr merge <number> --merge --match-head-commit <head-sha>`.
  GitHub settings currently allow merge commit, squash, and rebase; squash
  and rebase are not the standard and need a separate human decision.
  Auto-merge stays disabled, and the merge itself is always a human call.

### Post-merge synchronization

Confirm GitHub `main` is the merge commit, limited-fetch `origin/main`,
verify local `main` is an ancestor of `origin/main` with no local-only
commits, then fast-forward only. If local `main` has diverged or has
local-only commits, stop; do not auto-repair with merge or rebase.

- **Current branch is not `main`:** after the ancestry checks above, move
  only the reference with
  `git fetch . refs/remotes/origin/main:refs/heads/main`. This advances
  local `main` while keeping the current branch and working tree intact.
- **Current branch is `main`:** do not use a ref-update fetch against the
  checked-out branch. After the same ancestry checks, use
  `git merge --ff-only origin/main` instead.

### Local branch retirement

Retire locally only when all of the following hold:

- The corresponding PR is merged.
- The local branch SHA equals the PR head SHA.
- The branch is an ancestor of `main` and has no unmerged commits
  (`main..<branch>` empty; `git cherry` shows no patch-unique commits).
- There is no tree difference to `main` (`git diff --quiet main <branch>`).
- No other worktree uses the branch.
- Immediately before deleting, re-confirm SHA, PR state, open PRs,
  ancestry, and a clean working tree.
- Switch to `main` first, then delete with `git branch -d <branch>` only.
  If `-d` refuses, stop and report; never fall back to `-D`.

### Remote branch retirement

Retire remotely only when all of the following hold:

- The corresponding PR is merged.
- The remote-tracking ref, `git ls-remote`, and the GitHub API agree on
  the branch SHA, which equals the PR head SHA.
- The branch is an ancestor of `main` with no unmerged commits and no
  tree difference.
- No open PR uses the branch as head or base.
- Immediately before deleting, re-confirm SHA, PR state, open PRs, and
  ancestry.
- Delete with the normal `git push origin --delete <branch>` only. Do not
  use force forms or API-direct deletion, and do not mix in `prune`.
- Afterwards confirm absence via the GitHub API, `git ls-remote`, and the
  branch list, and confirm `main` and other branches are unchanged.
  (In the Phase 2-C7b measurement, the remote-tracking ref disappeared
  with the normal delete; that is an observation, not a guaranteed part
  of the procedure.)

### Exceptions

Exceptions are separate approval units, not part of the normal flow.

| Exception | Policy |
| --- | --- |
| Discarding an unmerged branch | Separate from normal retirement; decide preservation (for example a saved patch) explicitly before any forceful deletion |
| Closing a PR without merging | Record the reason; decide branch retention or retirement separately |
| A mistaken commit | Prefer a corrective follow-up commit; do not rewrite pushed history with force push |
| Emergency fix on `main` | Still go through a short-lived branch, PR, and required CI where at all possible |
| SHA mismatch | Stop the update or deletion and investigate; never auto-sync |
| CI unavailable | Do not merge and do not relax the Ruleset; wait or escalate the decision |
| Multiple worktrees | One worktree, one branch, one task; never delete a branch in use elsewhere |

### Ruleset and permission notes

Current Ruleset (`29106071`, "Protect main branch", active): required
checks `ci` and `quality` from GitHub Actions (integration_id `15368`),
strict policy `false`, required approvals `0`, no bypass actors, force
push and branch deletion prohibited, `delete_branch_on_merge: false`,
auto-merge disabled. Repository settings allow merge commit, squash, and
rebase; the operational standard remains the merge commit (see above).

Direct pushes to `main` are prohibited **as an operational rule**: work
integrates through PRs. Technically, the Ruleset contains a
`pull_request` rule requiring PRs for the default branch, which is the
mechanism intended to restrict updates to PR flow; the required-checks
rule by itself is not cited as a direct-push blocker. A direct-push
rejection was measured on 2027-01-01 in an isolated scratch
repository carrying the same ruleset settings (GH013: changes must
be made through a pull request); this repository's own `main` has
not been push-tested. Do not claim more than the configuration and
that scratch measurement show.

Level C is measured in the scratch replica and open for this
repository: PRs #22 and #23 showed the pending (BLOCKED) to success
(CLEAN) transition here, and on 2026-12-31 the replica rejected
merges for failing, pending, and missing required checks. Whether
this repository's ruleset blocks a merge attempt has not been
independently tested here. Keep this distinct from the
registration-level confirmation in "CI is the final gate" above.

OpenCode permissions as currently resolved (`opencode debug agents`,
2026-12-30): a normal `git push` is `ask` for Build and `deny` for
Plan, `general`, and `explore`; force-push forms are `deny`, and
project subagents deny shell writes by default. The Plan shell
resolution differs from Build where its agent rules append (for
example the `git push *` deny), but the Plan `edit` deny alone does
not make it write-proof — project shell allows for reads and static
checks still apply. An `ask` is not a guarantee of human approval in
environments that auto-resolve it. No permission changes accompany
this policy; see the Permissions rationale above as the source of
truth.

## Prerequisites and assumptions

- The `chrome-devtools-cli` skill is vendored at
  `.opencode/skills/chrome-devtools-cli/` from upstream
  `ChromeDevTools/chrome-devtools-mcp` (npm `chrome-devtools-mcp`,
  Apache-2.0; vendored at 1.16.0 — see the note at the top of its
  `SKILL.md`). Project skills shadow global ones, so updating the
  global copy alone has no effect here: to sync, update the npm
  package to a pinned version, re-copy the folder from
  `$(npm root -g)/chrome-devtools-mcp/skills/chrome-devtools-cli`
  plus the package-root `LICENSE` (kept in the skill folder), and
  reapply the vendoring note. The CLI binary itself still needs a
  global install on each machine (see the skill's
  `references/installation.md`).
- The `laravel-livewire` skill (`.opencode/skills/laravel-livewire/`)
  is this project's cross-layer playbook, scoped by its description to
  project-specific concepts (TaskForm, TaskActions/TaskQuery,
  TaskPolicy, user scoping, deadline semantics). It summarizes the
  workflow and points to the nearest `AGENTS.md` files for area rules;
  on any conflict the nearest `AGENTS.md` (and `docs/requirements.md`)
  win. Keep invariants there, procedures here. Generic Livewire, Volt,
  and Flux APIs belong to the Boost-generated skills below.
- **Laravel Boost skills (v2.11.1, generated; guidelines not enabled).**
  Boost-generated skills live in `.agents/skills/` (Boost's default
  path; OpenCode v2 detects it as a project compatibility skill
  source, verified 2026-12-15). Adopted: `livewire-development`,
  `volt-development`, `fluxui-development`, `laravel-best-practices`,
  `testing-best-practices`. Excluded via `config/boost.php`
  `skills.exclude` (the only customized part of the published
  template): `tailwindcss-development` (overlaps the project
  Tailwind/FullCalendar rules and triggers too broadly),
  `infer-conventions` (would create a second rule store in
  `.ai/rules`), and `deploying-to-cloud` (this project does not use
  Laravel Cloud; `boost.json` `"cloud": false` disables its discovery
  and was verified to affect only that integration skill).
  `pest-testing` appears in upstream docs but is not generated for
  this stack (verified in an isolated copy). Generated-skill rules:
  - Never hand-edit `.agents/skills/*`. `boost:update` deletes and
    rewrites managed skill directories, and `boost.json` `skills` is
    a tracking output, not a selection input — removing an entry
    there does not exclude a skill. Permanent exclusion belongs in
    `config/boost.php` `skills.exclude`.
  - Hand-written skills stay in `.opencode/skills/`
    (`laravel-livewire`, `chrome-devtools-cli`) and win over
    `.agents/skills/` on ID collision (verified experimentally). No
    custom skills under `.ai/skills/` are used today; if one is added
    later, Boost treats that directory as the protected source and
    mirrors it into `.agents/skills/` (symlink for plain Markdown).
  - Precedence: `docs/requirements.md` and the nearest `AGENTS.md`,
    then the project-specific `laravel-livewire` skill, then the
    Boost-generated generic skills (which themselves instruct
    following existing project conventions first).
  - To update, run `php artisan boost:update --no-discover` and
    review the diff; generated files are tracked in git. New upstream
    skills are added automatically on update unless excluded —
    re-check the adopted/excluded list above when that happens.
  - Boost v2 MCP surface changed: `application-info` and
    `list-routes` were removed. The server catalog offers
    `search-docs`, `browser-logs`, the `database-*` tools,
    `last-error`, `read-log-entries`, `get-absolute-url`, and
    `record-rule`. In this project `record-rule` is denied by
    permission and was not listed among the tools this client
    exposed on 2026-12-30 (8 read-only tools listed); see MCP
    posture below. Do not call `record-rule` unless recording a
    rule was explicitly requested and the deny has been
    deliberately revisited.
- OpenCode is the canonical harness client. Cursor / Cline / Copilot
  files (`.cursor/`, `.clinerules/`, `.github/`) are deliberately not
  changed by harness work unless explicitly requested; several are
  thin pointers to `AGENTS.md`. Known debt: Cline's completion
  criteria in `.clinerules/00-core.md` differ slightly from the
  `composer verify` flow above — revisit only if Cline use grows.
- `opencode2` on this machine is a local shell shim that execs
  `opencode` (both reported v2.7.0 as of 2026-12-30; re-check after
  OpenCode upgrades). Upstream documents a single `opencode`
  command. Nothing in the harness depends on the shim name.
- Laravel Boost MCP tools use the dev MySQL database; never point them at
  `database/e2e.sqlite` (root `AGENTS.md`).
- MCP posture: laravel-boost connected. The `laravel-boost_tinker`
  permission rule remains `ask` in `opencode.jsonc` as an independent
  permission control; the Boost v2 MCP catalog currently exposes no
  tinker tool (see the Boost skills bullet above for the actual tool
  list), so Artisan tinker via shell stays approval-gated by policy
  rather than by that rule alone. Playwright and Stitch disabled and
  globally denied, re-allowed only for their on-demand subagents via
  `/mcps`.
- Laravel Boost `record-rule` (which writes `.ai/rules/**`) is
  denied at the permission layer for every agent: the last rule
  in `opencode.jsonc` `permissions` is
  `{ "action": "laravel-boost_record-rule", "resource": "*",
  "effect": "deny" }` preceded by the comment `Laravel Boost:
  record-rule writes .ai/rules; keep read-only Boost tools only.`
  As of 2026-12-30, all 10 resolved agents were verified to
  resolve this action to `deny`, with no later allow overriding
  it observed in that configuration, and the previously verified
  read-only Boost tool resolutions were unchanged by this
  permission change. Laravel Boost as a whole is not denied.
  Runtime behavior was tested only in an isolated A/B copy on
  2026-12-31 (OpenCode v2.7.0, Laravel Boost v2.11.1): with the
  deny removed in the copy, `record-rule` was listed (9 tools);
  with the deny present, it was not (8 tools), and a single
  invocation attempt through the regular execute
  interface returned `Unknown tool
  'laravel-boost.record-rule'` and created no `.ai/`. Explicit
  call-time permission denial remains unverified: the regular
  interface did not expose the tool, so call-time permission
  behavior could not be observed through that interface. Do not
  describe call-time denial as proven. See
  `docs/harness-evaluation.md` for the evidence record. New,
  renamed, or removed Boost tools are not covered automatically: re-check the catalog and
  resolutions on every `boost:update`, and remember that a
  later agent-level allow (for example `laravel-boost_*` or
  `*`) appends after this deny and would override it.

## AGENTS.md hierarchy and Boost guidelines

- **Hierarchy.** Root `AGENTS.md` is the short map: overview,
  precedence, repository-wide rules, commands, safety, and the Boost
  Guidelines/Skills/MCP index. Area rules live in the nearest nested
  file (`app/`, `database/`, `resources/views/`, `resources/css/`,
  `resources/js/`, `tests/`); there is no `resources/AGENTS.md`.
  Generic framework detail belongs in skills, not in `AGENTS.md`
  files. Precedence is defined once in root `AGENTS.md`
  (user instructions and `docs/requirements.md` > project-specific
  `AGENTS.md` decisions > Boost Guidelines/Skills > official docs >
  general conventions); nested files do not restate it.
- **Guidelines are curated, not generated into the tree.**
  `boost.json` `"guidelines": false` disables guideline generation
  in `boost:update`/`boost:install` (verified against the v2.11.1
  source and in an isolated copy: with `false`, updates leave
  `AGENTS.md` byte-identical while skill sync still runs; with
  `true`, an update appends the full generated block). The full
  `<laravel-boost-guidelines>` block is therefore not committed.
  Selected v2
  guideline items were redistributed into the nested files they
  belong to (Artisan/make and Laravel 12 structure in `app/`,
  column-attribute retention in `database/`,
  single-root/`wire:key` in `resources/views/`, Livewire test
  assertions in `tests/`). Deliberately not adopted: the Pint
  guideline (`pint --dirty` — the project gate is check-only
  `pint --test`), the `.ai/rules` must-read block (that directory is
  not used), the deployments guideline (Cloud is disabled), and the
  documentation-files restriction (this project maintains harness
  docs proactively). `resources/css/` and `resources/js/` needed no
  guideline changes: the v2 Tailwind guideline is not generated for
  this stack, and Alpine loading already matches Boost's guidance
  (`resources/js/app.js` registers on `window.Alpine` from
  `livewire:init` and does not bundle Alpine itself).
- **Update procedure.** Never run `boost:update` in the main tree
  without reviewing the block it appends or replaces in root
  `AGENTS.md`. Instead: copy the project to an isolated directory
  (no `.env` or secrets, no symlinked `vendor/` — `base_path()` must
  resolve inside the copy; run with `APP_ENV=local APP_DEBUG=true`),
  run `php artisan boost:install --guidelines --no-interaction`
  there, classify each generated section (adopt as-is / duplicate /
  conflict-project-wins / move to skill / not needed / verify first),
  redistribute only the adopted items, then re-check with
  `git diff` that no existing rule was lost and no generated block
  was committed. Skills follow the sync rules in the Boost skills
  bullet above.
- **MCP v2 policy** (conditional use; full text in root `AGENTS.md`):
  `search-docs` for API/version-dependent questions only,
  `database-schema` before schema work, `database-query` read-only
  unless a write was explicitly confirmed, log tools only for logged
  errors, `get-absolute-url` when sharing project URLs. `record-rule`
  is permission-denied in this project (see MCP posture); do not rely
  on it, never point database tools at SQLite files, and keep the
  tinker `ask` permission.
  Removed in v2: `application-info`, `list-routes`,
  `list-artisan-commands`, `get-config` — use `php artisan list`,
  `route:list`, and `config:show` via the shell instead (the last
  stays `ask` because it can print env-derived secrets).

## Compaction

No model is pinned in project config; provider catalog limits apply
as-is. Baseline model recorded at design time (2026-12): the active
free session model was `opencode/muse-ember-1.1-free` with catalog
context 1048576 / output 270000 / cost 0 (checked via `/api/model`;
re-check there if the active model changes). That baseline is a
historical record of the design-time check, not a current
recommendation or pin. The compaction settings
are model-independent: `buffer` is a percentage of the active model's
context window kept free (`"20%"` ⇒ compaction near ~80% full on any
window size), and `keep.tokens: 24000` (default 15000) retains more
recent tool output beside the summary. An earlier per-model provider
override (for a since-rotated free model) was removed as stale; do not
re-add per-model limit overrides without a catalog mismatch to fix.

## Failure handling

- Verify failures introduced by your change: smallest fix, re-run the
  failing command. Unrelated failures: report, do not weaken tests or
  suppress rules to get green.
- Permission `ask` you did not expect: check whether the command matches
  the allowlist shapes exactly (patterns are whole-value; `npm run build`
  does not cover `npm run build --watch`). Widen the allowlist in
  `opencode.jsonc` with a comment saying why, instead of approving
  broadly with "always".
- Scanner errors on shell: split compound/dynamic commands into simple
  subcommands the scanner can see.
- Config sanity after edits: `opencode debug config` parses the merged
  config, `opencode debug agents` shows each agent's resolved rule list.
