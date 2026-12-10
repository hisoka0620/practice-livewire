# Harness Notes — OpenCode

Why the project harness (`opencode.jsonc`, `.opencode/agents/`, composer
scripts, git hooks) is shaped the way it is, and what to do when it bites.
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
  live: `git status --short && git push --dry-run ...` was rejected as a
  whole. Unanalyzable input (`eval`, malformed syntax) fails with a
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
  plus branch protection (required status checks, no direct pushes to
  protected branches), not local rules.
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
- **Tail denies** (last, so nothing reopens them): `git push`,
  `migrate:fresh/reset`, `db:wipe`, `git reset --hard`, `rm -rf`, `sudo`,
  plus hook tampering — `*--no-verify*`, leading `git commit -n`, and
  `git -c ...core.hooksPath` / `git config ...core.hooksPath`.
  `git commit *-n *` general position is only `ask`: as a substring it
  also matches commit messages such as `-m "see -n flag"`, so denying it
  would false-positive; the unambiguous leading-flag form is denied.
- **Agent-append trap**: because agent rules are appended after global
  rules, a broad agent `shell * ask` would downgrade the global tail
  denies to asks for that agent. The `reviewer` therefore re-asserts the
  critical denies after its allows. Keep this pattern for new subagents
  that declare shell rules.
- **Read-only subagents are enforced by permissions, not prompts.** The
  `edit` deny removes the tool entirely (confirmed: the reviewer session
  has no edit tool), pint is allowlisted only with `--test`, and every
  subagent (`reviewer`, `ui-reviewer`, `e2e-prober`) defaults shell to
  `deny` with only its task-specific commands allowed — `ask` is not used
  for subagent shell because some clients auto-resolve it in background
  sessions. Each subagent's rule array also ends with `deny` rules
  (re-asserted tail denies, then subagent/edit denies).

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
files plus `composer analyse`; ESLint on staged JS/TS plus typecheck when
TS changes. Pest is intentionally excluded (covered by `composer verify`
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
  so a bypassed local hook still faces the full check before merge.
- **Partial staging limitation.** The hook inspects staged paths but the
  tools read working-tree files, so unstaged hunks of a partially staged
  file are included in the check. Deleted files are excluded
  (`--diff-filter=ACM`). For exactness, run `composer verify`.
- **Measured cost**: 2026-12-10, one staged PHP file — Pint `--test` +
  PHPStan (warm cache) completed in ~4.9s total; a probe file with a
  PHPStan type error correctly exited 1. At this scale `analyse` stays
  in pre-commit; revisit splitting it to pre-push only if runtime grows.
- **No conflicts found**: `.git/hooks/` contained only samples and
  `core.hooksPath` was unset. `.cursor/hooks/` is a Cursor IDE listener
  (different event namespace) and coexists unchanged.

## Prerequisites and assumptions

- The `chrome-devtools-cli` skill lives globally at
  `~/.config/opencode/skills/chrome-devtools-cli/` (not vendored). UI
  verification needs it installed on each machine; see "UI検証" in
  `resources/views/AGENTS.md`.
- `opencode2` on this machine is a local shell shim that execs
  `opencode` (both report v2.5.0); upstream documents a single `opencode`
  command. Nothing in the harness depends on the shim name.
- Laravel Boost MCP tools use the dev MySQL database; never point them at
  `database/e2e.sqlite` (root `AGENTS.md`).
- MCP posture is unchanged: laravel-boost connected (tinker asks),
  Playwright and Stitch disabled and globally denied, re-allowed only for
  their on-demand subagents via `/mcps`.

## Compaction

`hy4-flash-free` catalog limits (checked via `/api/model`): context
1048576, input 983040, output 65536. The compaction window follows the
input limit, so `buffer: "20%"` keeps ~197k tokens free and starts
automatic compaction near ~786k; `keep.tokens: 24000` (default 15000)
retains more recent tool output beside the summary. The same percentage
on a 128k model compacts at ~80% full, so the setting is portable. The
project's provider override sets only `context` (same value as the
catalog); `input` is deliberately left at the catalog value.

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
