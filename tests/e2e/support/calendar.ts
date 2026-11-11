import { expect, test, type Page } from "@playwright/test";

/**
 * Sign in and open the calendar as the spec's dedicated user.
 *
 * Every spec file owns its seeded user (E2ESeeder maps `calendar-<name>`
 * spec file names to `calendar-<name>@example.test`), so two Playwright
 * workers running different specs never share task data and one spec's
 * failure residue cannot break another spec's assertions. The email is
 * derived from the calling spec's file name; pass `email` explicitly only
 * when the file name does not follow that convention (e.g. the screenshot
 * suite's dedicated account).
 *
 * Tests that need their own fixture data should prefer
 * `seedAndOpenCalendar` (support/seed.ts), which provisions a dedicated
 * account per test through the test-only /testing/seed endpoint.
 */
export async function signInAndOpenCalendar(page: Page, email?: string) {
    const target =
        email ??
        test
            .info()
            .file.match(/(calendar-[\w-]+)\.spec\.ts$/)?.[1]
            ?.concat("@example.test");

    if (!target) {
        throw new Error(
            "Could not derive the spec's dedicated E2E user from the file " +
                "name; pass an email to signInAndOpenCalendar explicitly.",
        );
    }

    await page.goto("/todo-list");
    await page.getByLabel("Email address").fill(target);
    await page.getByRole("textbox", { name: "Password" }).fill("password");
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/todo-list$/);
    await page.getByRole("button", { name: "Calendar", exact: true }).click();
}

/**
 * A reload reboots the Livewire page ($view resets to the task list), so the
 * calendar is re-opened via the Calendar button.
 */
export async function reloadAndOpenCalendar(page: Page) {
    await page.reload();
    await page.getByRole("button", { name: "Calendar", exact: true }).click();
}
