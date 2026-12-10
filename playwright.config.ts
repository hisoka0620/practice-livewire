import { defineConfig } from "@playwright/test";
import { availableParallelism } from "node:os";
import { resolve } from "node:path";
import { E2E_SEED_TOKEN } from "./tests/e2e/support/env";

const baseURL = "http://127.0.0.1:8017";
const databasePath = resolve(process.cwd(), "database/e2e.sqlite");
// Keep two workers on CI as well: one worker runs every test in a single
// Chromium process, which crashed with "session closed" during the long
// viewport loop in calendar-toolbar-layout.spec.ts. WAL + busy timeout and
// the four PHP server workers below make the shared database safe here.
const workers = Math.min(2, Math.max(1, Math.floor(availableParallelism() / 2)));
const testEnvironment = {
    APP_ENV: "testing",
    DB_CONNECTION: "sqlite",
    DB_DATABASE: databasePath,
    // WAL + busy timeout: two Playwright workers (each backed by up to 4 PHP
    // server workers) write to the same e2e.sqlite, so writers must wait on
    // lock contention instead of failing instantly with "database is locked".
    DB_JOURNAL_MODE: "WAL",
    DB_BUSY_TIMEOUT: "5000",
    CACHE_STORE: "array",
    QUEUE_CONNECTION: "sync",
    SESSION_DRIVER: "file",
    // Token for the test-only /testing/seed endpoint (see config/e2e.php,
    // tests/e2e/support/env.ts).
    E2E_SEED_TOKEN,
};

export default defineConfig({
    testDir: "./tests/e2e",
    globalSetup: "./tests/e2e/global-setup.ts",
    fullyParallel: false,
    workers,
    // Retries only on CI: local runs must surface flakes immediately, but CI
    // cannot re-run by hand, so one flaky drag shouldn't fail the pipeline.
    retries: process.env.CI ? 1 : 0,
    projects: [
        {
            name: "chromium",
            use: { browserName: "chromium" },
        },
    ],
    use: {
        baseURL,
        timezoneId: "America/Los_Angeles",
        viewport: { width: 1440, height: 1000 },
        trace: "retain-on-failure",
        // GitHub's Linux runners have a small /dev/shm; Chromium can lose its
        // renderer on memory-heavy pages. Use the shared-memory workaround
        // only on CI so local runs keep the browser's default behavior.
        launchOptions: process.env.CI
            ? { args: ["--disable-dev-shm-usage"] }
            : {},
    },
    webServer: {
        command: "php artisan serve --host=127.0.0.1 --port=8017",
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        env: {
            ...testEnvironment,
            // The built-in server is single-threaded by default; without
            // extra workers, two Playwright workers can pile up requests
            // on one endpoint and time out waiting for a redirect.
            PHP_CLI_SERVER_WORKERS: "4",
        },
    },
});
