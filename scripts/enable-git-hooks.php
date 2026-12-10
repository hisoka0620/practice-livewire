<?php

declare(strict_types=1);

/*
 * Point git at the tracked .githooks/ directory.
 *
 * Runs from composer post-install-cmd / post-update-cmd and via
 * `composer hooks:enable`. Deliberately never fails: a missing git binary
 * or a non-repository directory must not break `composer install`
 * (e.g. in CI containers). The hooks themselves are documented in
 * docs/harness.md.
 */

$git = trim((string) shell_exec('command -v git 2>/dev/null'));

if ($git === '') {
    fwrite(STDERR, "enable-git-hooks: git not found; skipping\n");

    exit(0);
}

exec('git rev-parse --is-inside-work-tree 2>/dev/null', $inside, $insideCode);

if ($insideCode !== 0 || ($inside[0] ?? '') !== 'true') {
    fwrite(STDERR, "enable-git-hooks: not inside a git work tree; skipping\n");

    exit(0);
}

exec('git config core.hooksPath .githooks', $output, $code);

if ($code !== 0) {
    fwrite(STDERR, "enable-git-hooks: failed to set core.hooksPath\n");

    exit(0);
}

echo "enable-git-hooks: core.hooksPath set to .githooks\n";
