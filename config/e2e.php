<?php

return [

    // Token shared with the Playwright E2E runner (tests/e2e/support/env.ts)
    // and passed to the e2e server through E2E_SEED_TOKEN. The seed endpoint
    // is only registered when APP_ENV=testing, so this value is not a secret
    // for production — it only gates the test-only endpoint.
    'token' => env('E2E_SEED_TOKEN'),

];
