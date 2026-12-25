---
description: Summarize opencode stats against the harness evaluation baseline (read-only)
---

Run `opencode stats --project . --days <days> --json`, where `<days>` is
$ARGUMENTS if it is a positive number, otherwise 30. Summarize the
result: sessions, subagent calls, prompts, steps (also steps per
prompt), tokens (input/output/reasoning/cache read), cost, tool totals
(calls/succeeded/failed/unfinished and succeeded %), and the tools with
the highest failure counts. Compare against the baseline and latest
snapshot in `docs/harness-evaluation.md`, normalized per prompt and per
session — not raw totals alone. State the caveats from that file:
`failed` mixes intentional permission denials with real errors and
cannot be separated from stats alone, and steps are window aggregates,
not per-task values. This command is read-only: do NOT write or edit
`docs/harness-evaluation.md` or any other file. Ledger updates happen
only on a separate explicit request outside this command.
