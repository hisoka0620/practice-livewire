---
description: Read-only review of the current diff via the reviewer subagent
agent: reviewer
subagent: true
---

Review $ARGUMENTS for correctness, regressions, and AGENTS.md conventions. If $ARGUMENTS is empty, review the current changes (`git status`, `git diff`, and `git diff --cached` for staged changes). Report findings in severity order with path:line references and end with a verdict (approve / needs changes). Do not edit files.
