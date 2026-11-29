#!/bin/bash
# Remind the agent to use the chrome-devtools-cli skill after UI files change.
# Hook input is JSON on stdin; postToolUse payload shapes can vary, so scan all
# string values for a project-relative UI path instead of assuming a field name.
set -u

input=$(cat)

path=$(printf '%s' "$input" | jq -r '[.. | strings | select(test("^resources/(views|css|js)/"))] | .[0] // empty' 2>/dev/null || true)

if [ -n "$path" ]; then
    jq -n --arg path "$path" '{
        additional_context: (
            "UI file changed: " + $path + ". "
            + "Load the chrome-devtools-cli skill and verify the affected breakpoints in a live browser "
            + "(320, 375, 390, 480, 639, 768, 1024, 1440) with resize_page, take_screenshot, "
            + "get_css_styles, and evaluate_script before iterating on build/E2E cycles."
        )
    }'
else
    printf '{}\n'
fi
