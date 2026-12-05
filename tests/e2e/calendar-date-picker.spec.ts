import { expect, test } from "@playwright/test";
import { signInAndOpenCalendar } from "./support/calendar";
import { seedAndOpenCalendar } from "./support/seed";


test("closes the date picker on outside clicks in month and week views", async ({
    page,
}) => {
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    await page.setViewportSize({ width: 1280, height: 900 });
    await signInAndOpenCalendar(page);

    const datePicker = page.locator(
        'input[type="text"][placeholder="Select Date.."]',
    );
    const pickerCalendar = page.locator(".flatpickr-calendar");
    const outsideTarget = page.locator("[data-calendar-period]");

    await datePicker.click();
    await expect(pickerCalendar).toBeVisible();
    await outsideTarget.click();
    await expect(pickerCalendar).toBeHidden();

    await page.locator('[data-calendar-view="timeGridWeek"]').click();
    await expect(page.locator(".fc-timegrid")).toBeVisible();
    await datePicker.click();
    await expect(pickerCalendar).toBeVisible();
    await outsideTarget.click();
    await expect(pickerCalendar).toBeHidden();
});

test.describe("mobile date picker", () => {
    test.use({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
    });

    test("closes the date picker when tapping outside", async ({ page }) => {
        await page.clock.install({
            time: new Date("2026-10-01T12:00:00-07:00"),
        });
        await signInAndOpenCalendar(page);

        const datePicker = page.locator(
            'input[type="text"][placeholder="Select Date.."]',
        );
        const pickerCalendar = page.locator(".flatpickr-calendar");

        await datePicker.tap();
        await expect(pickerCalendar).toBeVisible();
        await page.locator("[data-calendar-period]").tap();
        await expect(pickerCalendar).toBeHidden();
    });
});

test("keeps the date picker synchronized across calendar views and jumps", async ({
    page,
}) => {
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    await signInAndOpenCalendar(page);

    const datePicker = page.locator(
        'input[type="text"][placeholder="Select Date.."]',
    );
    const periodTitle = page.locator("[data-calendar-period]");
    await expect(datePicker).toHaveValue("October 2026");
    await expect(periodTitle).toContainText("October 2026");

    for (const width of [320, 390, 640, 768, 1024, 1280, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        // Flux's sidebar relayouts asynchronously right after a viewport
        // resize and momentarily pinches the main column (measured 64px wide
        // mid-transition), so a single-shot evaluate can catch the transient
        // and fail spuriously. Retry the whole measurement until the layout
        // settles — a persistent overflow still fails via the toPass timeout.
        await expect(async () => {
            const layout = await page.evaluate(() => {
                const title = document.querySelector("[data-calendar-period]");
                const date = document.querySelector(
                    "[data-calendar-toolbar-date]",
                );
                const titleBounds = title.getBoundingClientRect();
                const controlsBounds = document
                    .querySelector("#calendar-controls")
                    .getBoundingClientRect();
                const titleStyle = getComputedStyle(title);
                const navigationBounds = document
                    .querySelector('[data-calendar-nav="prev"]')
                    .parentElement.getBoundingClientRect();

                return {
                    titleCentered:
                        Math.abs(
                            (titleBounds.left + titleBounds.right) / 2 -
                                (controlsBounds.left + controlsBounds.right) /
                                    2,
                        ) <= 1,
                    monthTitleFollowsNavigation:
                        titleBounds.left >= navigationBounds.right - 1,
                    titleFits:
                        title.scrollWidth <= title.clientWidth &&
                        titleStyle.textOverflow !== "ellipsis",
                    titleWidth: {
                        scroll: title.scrollWidth,
                        client: title.clientWidth,
                        overflow: titleStyle.textOverflow,
                        flexBasis: titleStyle.flexBasis,
                    },
                    dateFits:
                        date.scrollWidth <= date.clientWidth &&
                        getComputedStyle(date).textOverflow !== "ellipsis",
                    datePickerHasFluxWrapper: Boolean(
                        date.closest("[data-flux-input]"),
                    ),
                };
            });

            if (width >= 1440) {
                expect(layout.titleCentered, `title center at ${width}px`).toBe(
                    false,
                );
                expect(layout.monthTitleFollowsNavigation).toBe(true);
            }
            expect(
                layout.titleFits,
                `title fits at ${width}px: ${JSON.stringify(layout.titleWidth)}`,
            ).toBe(true);
            expect(layout.dateFits, `date fits at ${width}px`).toBe(true);
            expect(
                layout.datePickerHasFluxWrapper,
                `date picker Flux wrapper at ${width}px`,
            ).toBe(false);
        }).toPass();
    }

    await page.locator('[data-calendar-view="timeGridWeek"]').click();
    await expect(page.locator(".fc-timegrid")).toBeVisible();
    await expect(datePicker).toHaveValue("October 1, 2026");
    await expect(periodTitle).toHaveText("Sep 27 – Oct 3, 2026");
    for (const width of [640, 768, 1024, 1280, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        // Same sidebar-settle retry as the month loop above: a single
        // evaluate can catch the main column mid-relayout after a resize.
        await expect(async () => {
            const layout = await page.evaluate(() => {
                const title = document.querySelector("[data-calendar-period]");
                const date = document.querySelector(
                    "[data-calendar-toolbar-date]",
                );
                const titleBounds = title.getBoundingClientRect();
                const controlsBounds = document
                    .querySelector("#calendar-controls")
                    .getBoundingClientRect();

                return {
                    titleFits:
                        title.scrollWidth <= title.clientWidth &&
                        getComputedStyle(title).textOverflow !== "ellipsis",
                    titleCentered:
                        Math.abs(
                            (titleBounds.left + titleBounds.right) / 2 -
                                (controlsBounds.left + controlsBounds.right) /
                                    2,
                        ) <= 1,
                    dateFits:
                        date.scrollWidth <= date.clientWidth &&
                        getComputedStyle(date).textOverflow !== "ellipsis",
                };
            });

            expect(layout.titleFits, `week title at ${width}px`).toBe(true);
            expect(layout.dateFits, `week date at ${width}px`).toBe(true);
            if (width >= 1440) {
                expect(
                    layout.titleCentered,
                    `week title center at ${width}px`,
                ).toBe(true);
            }
        }).toPass();
    }

    await page.locator('[data-calendar-nav="next"]').click();
    await expect(datePicker).toHaveValue("October 4, 2026");
    await page.locator('[data-calendar-nav="today"]').click();
    await expect(datePicker).toHaveValue("September 27, 2026");

    await page.locator('[data-calendar-view="dayGridMonth"]').click();
    await expect(page.locator(".fc-daygrid")).toBeVisible();
    await expect(datePicker).toHaveValue("October 2026");

    await datePicker.click();
    await page
        .locator(".flatpickr-monthSelect-month")
        .filter({ hasText: "Nov" })
        .click();
    await expect(datePicker).toHaveValue("November 2026");
    await expect(periodTitle).toContainText("November 2026");

    await page.locator('[data-calendar-view="timeGridWeek"]').click();
    await expect(datePicker).toHaveValue("November 1, 2026");
    await datePicker.click();
    await page
        .locator('.flatpickr-day[aria-label="November 15, 2026"]')
        .click();
    await expect(datePicker).toHaveValue("November 15, 2026");
});

test("keeps mobile in month view and synchronizes after resizing", async ({
    page,
}) => {
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    await page.setViewportSize({ width: 320, height: 844 });
    await seedAndOpenCalendar(page, [
        {
            title: "Responsive calendar task",
            deadline: "2026-10-15T10:00:00-07:00",
        },
    ]);

    const datePicker = page.locator(
        'input[type="text"][placeholder="Select Date.."]',
    );
    const weekButton = page.locator('[data-calendar-view="timeGridWeek"]');
    const taskTitle = "Responsive calendar task";

    for (const width of [320, 390]) {
        await page.setViewportSize({ width, height: 844 });
        await expect(page.locator("#task-calendar .fc-daygrid")).toBeVisible();
        await expect(weekButton).toBeHidden();
        await expect(datePicker).toHaveValue("October 2026");
    }

    const event = page
        .locator('#task-calendar [data-date="2026-10-15"] .fc-event')
        .filter({ hasText: taskTitle });
    await expect(event).toBeVisible();

    for (const width of [320, 639, 640, 1280, 640, 639]) {
        await page.setViewportSize({
            width,
            height: width <= 639 ? 844 : 900,
        });
        await expect(page.locator(".fc-priority-badge")).toHaveCount(0);
        await expect(event).toBeVisible();
    }

    await page.setViewportSize({ width: 1280, height: 900 });
    await expect(page.locator(".fc-priority-badge")).toHaveCount(0);
    await expect(weekButton).toBeVisible();
    await expect(weekButton).toBeEnabled();
    await weekButton.click();
    await expect(page.locator("#task-calendar .fc-timegrid")).toBeVisible();
    await expect(datePicker).toHaveValue("October 1, 2026");
    await page.locator('[data-calendar-nav="next"]').click();
    await expect(datePicker).toHaveValue("October 4, 2026");
    await page.locator('[data-calendar-nav="next"]').click();
    await expect(datePicker).toHaveValue("October 11, 2026");
    await expect(
        page.locator("#task-calendar .fc-event").filter({ hasText: taskTitle }),
    ).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator("#task-calendar .fc-daygrid")).toBeVisible();
    await expect(weekButton).toBeHidden();
    await expect(datePicker).toHaveValue("October 2026");
    await expect(event).toBeVisible();
});

// The view and the displayed period live in the URL (requirements §5.3), so
// a reload or a bookmark reopens the same calendar without localStorage.
