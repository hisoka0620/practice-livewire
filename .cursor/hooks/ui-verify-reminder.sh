#!/bin/bash
# Remind the agent to use the chrome-devtools-cli skill after UI files change.
# Hook input is JSON on stdin; postToolUse payload shapes can vary, so scan all
# string values for a project-relative UI path instead of assuming a field name.
set -u

input=$(cat)

path=$(printf '%s' "$input" | jq -r '[.. | strings | select(test("^resources/(views|css|js)/"))] | .[0] // empty' 2>/dev/null || true)

if [ -n "$path" ]; then
    # Keep details in AGENTS.md so there is a single source of truth. The hook
    # only signals that a UI file changed; no hook runs before build or E2E.
    jq -n --arg path "$path" '{
        additional_context: (
            "UI file changed: " + $path + ". "
            + "Follow the AGENTS.md UI verification rule: load the chrome-devtools-cli "
            + "skill and verify the live browser after this change."
        )
    }'
else
    printf '{}\n'
fi
