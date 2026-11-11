/**
 * Token shared between the Playwright runner and the test-only seed
 * endpoint. playwright.config.ts passes it to the e2e PHP server through
 * the E2E_SEED_TOKEN env key (keep in sync with global-setup.ts), and
 * support/seed.ts sends it as the X-E2E-Seed-Token header. The endpoint is
 * only registered when APP_ENV=testing, so this value gates no production
 * surface.
 */
export const E2E_SEED_TOKEN = "e2e-seed-token-local";
