import { expect, test, type Page, type Response } from "@playwright/test";

/**
 * True for the Livewire update that fetches the calendar's events
 * (`CalendarView::loadEvents`). Calendar interactions run on the grid, so
 * specs must wait for this response instead of racing the loading overlay.
 */
export function isCalendarLoadResponse(response: Response): boolean {
    return (
        response.url().includes("/livewire/update") &&
        (response.request().postData() ?? "").includes("loadEvents")
    );
}

/**
 * The calendar's loading overlay intercepts pointer events while events are
 * fetched. Wait until it is hidden before clicking or dragging the grid.
 */
export async function waitForCalendarIdle(page: Page): Promise<void> {
    await expect(
        page.locator('#calendar-container [x-ref="tableOverlay"]'),
    ).toBeHidden();
}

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

    await page.goto("/calendar");
    await page.getByLabel("Email address").fill(target);
    await page.getByRole("textbox", { name: "Password" }).fill("password");
    const initialLoad = page.waitForResponse(isCalendarLoadResponse);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/calendar$/);
    await initialLoad;
    await waitForCalendarIdle(page);
}

/**
 * The calendar is a screen with its own route, so a reload keeps it open.
 */
export async function reloadAndOpenCalendar(page: Page) {
    await page.reload();
}
