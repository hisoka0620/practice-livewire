---
description: Investigate an E2E failure with Playwright MCP; run only on failure, not as a routine UI check
agent: e2e-prober
subagent: true
---

Investigate the requested E2E failure with the Playwright MCP tools. Request: $ARGUMENTS. Do not use this for routine post-UI verification. Prerequisite: the playwright MCP server must be connected from the parent session via `/mcps` first; if the tools are unavailable, stop and report that prerequisite instead of guessing. Follow your agent instructions for the investigation steps and report. Do NOT edit project code.
