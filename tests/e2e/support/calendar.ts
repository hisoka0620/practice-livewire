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

/** The seeded account for the calling `calendar-<name>.spec.ts` file. */
export function specUserEmail(): string {
    const slug = test.info().file.match(/(calendar-[\w-]+)\.spec\.ts$/)?.[1];

    if (!slug) {
        throw new Error(
            "Could not derive the spec's dedicated E2E user from the file " +
                "name; pass an email to signInAndOpenCalendar explicitly.",
        );
    }

    return `${slug}@example.test`;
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
    const target = email ?? specUserEmail();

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

export type SettledCalendarOptions = {
    /** FullCalendar must have finished re-rendering for the current width. */
    passive?: boolean;
    /** Month-view week rows; pass null to skip (e.g. while in week view). */
    monthRows?: number | null;
    /** Popover DOM count. Mobile must be 0. */
    popovers?: number;
    /** No horizontal scroll after the resize. */
    scrollOK?: boolean;
};

/**
 * Wait until the calendar has fully settled after a viewport change: the
 * harness is passive, the month grid is drawn, and no stale popover is left.
 */
export async function expectCalendarSettled(
    page: Page,
    options: SettledCalendarOptions = {},
): Promise<void> {
    const expected: Record<string, unknown> = {
        passive: options.passive ?? true,
        popovers: options.popovers ?? 0,
        scrollOK: options.scrollOK ?? true,
    };
    const monthRows = options.monthRows === undefined ? 6 : options.monthRows;
    if (monthRows !== null) {
        expected.monthRows = monthRows;
    }

    await expect
        .poll(() =>
            page.evaluate(() => ({
                passive: Boolean(
                    document
                        .querySelector("#task-calendar .fc-view-harness")
                        ?.classList.contains("fc-view-harness-passive"),
                ),
                monthRows: document.querySelectorAll(
                    "#task-calendar .fc-daygrid-body tbody tr",
                ).length,
                popovers: document.querySelectorAll(
                    "#task-calendar .fc-popover",
                ).length,
                scrollOK:
                    document.documentElement.scrollWidth <= innerWidth + 1,
            })),
        )
        .toMatchObject(expected);
}

/**
 * Apply several viewport changes back-to-back (DevTools' device toolbar and
 * real rotation fire resize bursts) and assert the settled state afterwards.
 */
export async function resizeBurst(
    page: Page,
    viewports: Array<{ width: number; height: number }>,
    expected: SettledCalendarOptions = {},
): Promise<void> {
    for (const viewport of viewports) {
        await page.setViewportSize(viewport);
    }
    await expectCalendarSettled(page, expected);
}

/** Simulate a real device rotation event. */
export async function dispatchOrientationChange(page: Page): Promise<void> {
    await page.evaluate(() =>
        window.dispatchEvent(new Event("orientationchange")),
    );
}

/**
 * Resize through Chrome's device-toolbar emulation (mobile device metrics).
 * Unlike page.setViewportSize, this can leave window.innerWidth stale while
 * the CSS layout viewport already reflects the new width, so popover bounds
 * must be checked against the calendar harness, not innerWidth.
 */
export async function setDeviceViewport(
    page: Page,
    width: number,
    height = 900,
): Promise<void> {
    const cdp = await page.context().newCDPSession(page);
    try {
        await cdp.send("Emulation.setDeviceMetricsOverride", {
            width,
            height,
            deviceScaleFactor: 1,
            mobile: true,
            screenWidth: width,
            screenHeight: height,
        });
    } finally {
        await cdp.detach();
    }
}
