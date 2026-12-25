---
description: Format changed PHP files with Pint
---

This is an explicit formatting fix, not a verification gate (verification stays check-only via `composer verify:php`). Check `git status` first to know the intended scope, run `vendor/bin/pint --dirty`, then inspect the diff (`git diff --stat` plus a spot-check) and confirm no unrelated files were modified. Report which files were modified.
