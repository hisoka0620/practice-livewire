import { expect, test } from "@playwright/test";
import { signInAndOpenCalendar } from "./support/calendar";
import { seedAndOpenCalendar } from "./support/seed";


test("fits a six-week month on mobile and preserves desktop sizing", async ({
    page,
}) => {
    await page.clock.install({
        time: new Date("2026-08-01T12:00:00-07:00"),
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await signInAndOpenCalendar(page);

    const dayCells = page.locator("#task-calendar .fc-daygrid-day");
    await expect(dayCells).toHaveCount(42);
    await expect(
        page.locator('#task-calendar [data-date="2026-08-01"]'),
    ).toBeVisible();
    await expect(
        page.locator('#task-calendar [data-date="2026-08-31"]'),
    ).toBeVisible();

    const mobileSize = await page.evaluate(() => {
        const container = document.querySelector("#calendar-container");
        const cell = document.querySelector(
            "#task-calendar .fc-daygrid-day-frame",
        );
        const cells = Array.from(
            document.querySelectorAll("#task-calendar .fc-daygrid-day"),
        );
        // Week rows (the daygrid body's tbody rows) must all share one height:
        // stretched mobile containers used to compensate around content rows,
        // leaving empty weeks shorter than the weeks holding event chips.
        const weekRows = Array.from(
            document.querySelectorAll(
                "#task-calendar .fc-daygrid-body > table > tbody > tr",
            ),
        );
        const containerBounds = container.getBoundingClientRect();
        const gridBottom = Math.max(
            ...cells.map((day) => day.getBoundingClientRect().bottom),
        );

        return {
            weekRowHeights: weekRows.map((row) =>
                Math.round(row.getBoundingClientRect().height),
            ),
            minCellHeight: getComputedStyle(cell).minHeight,
            gridBottom,
            containerBottom: containerBounds.bottom,
        };
    });

    // The mobile container is auto-sized (the FullCalendar height option is
    // "auto" there, see getCalendarHeight), so its height is whatever the six
    // uniform rows need — the contract is "no in-calendar clipping and equal
    // week rows", not a fixed container height. Rows sit above the compact
    // 44px frame minimum with only sub-pixel rounding left, so allow the
    // ±1px a table row layout produces while forbidding a visible spread
    // between event and empty weeks.
    expect(mobileSize.minCellHeight).toBe("44px");
    const mobileRowSpread =
        Math.max(...mobileSize.weekRowHeights) -
        Math.min(...mobileSize.weekRowHeights);
    expect(mobileRowSpread).toBeLessThanOrEqual(1);
    expect(mobileSize.gridBottom).toBeLessThanOrEqual(
        mobileSize.containerBottom + 1,
    );

    await page.locator('[data-calendar-nav="next"]').click();
    await page.locator('[data-calendar-nav="next"]').click();
    const event = page
        .locator(
            '#task-calendar .fc-daygrid-day[data-date="2026-10-01"] .fc-event',
        )
        .filter({ hasText: "Timezone boundary task" });
    await expect(event).toBeVisible();

    for (const width of [320, 390]) {
        await page.setViewportSize({ width, height: 844 });
        await expect(event).toBeVisible();
        await page.screenshot({
            path: `test-results/calendar-responsive-${width}.png`,
            fullPage: true,
        });

        // The month cell is visual only: the date tap selects the day and
        // the day-list card below the grid opens the task modal.
        await page
            .locator('#task-calendar .fc-daygrid-day[data-date="2026-10-01"] .fc-daygrid-day-number')
            .click();
        // FullCalendar queues the date-click callback through a timer; the
        // pinned clock needs one flush before the day list updates.
        await page.clock.runFor(100);
        const dayCard = page
            .locator("[data-calendar-day-tasks] button")
            .filter({ hasText: "Timezone boundary task" });
        await expect(dayCard).toBeVisible();
        await dayCard.click();
        const editDialog = page.getByRole("dialog");
        await expect(editDialog.getByLabel("Title")).toHaveValue(
            "Timezone boundary task",
        );
        await editDialog.getByRole("button", { name: "Close modal" }).click();
    }

    await page.setViewportSize({ width: 1440, height: 800 });
    const desktopSize = await page.evaluate(() => ({
        containerHeight: document
            .querySelector("#calendar-container")
            .getBoundingClientRect().height,
        minCellHeight: getComputedStyle(
            document.querySelector("#task-calendar .fc-daygrid-day-frame"),
        ).minHeight,
    }));

    expect(desktopSize.containerHeight).toBeGreaterThanOrEqual(557);
    expect(desktopSize.minCellHeight).toBe("88px");
});

test("fits the month at 900px, 800px, and 600px", async ({ page }) => {
    await page.clock.install({
        time: new Date("2026-08-01T12:00:00-07:00"),
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAndOpenCalendar(page);

    for (const height of [900, 800, 600]) {
        await page.setViewportSize({ width: 1440, height });

        await expect(async () => {
            const layout = await page.evaluate(() => {
                const container = document.querySelector("#calendar-container");
                const grid = document.querySelector("#task-calendar .fc-daygrid");
                const rows = Array.from(
                    document.querySelectorAll(
                        "#task-calendar .fc-daygrid-body > table > tbody > tr",
                    ),
                );
                const rowHeights = rows.map((row) =>
                    row.getBoundingClientRect().height,
                );

                return {
                    pageScrolls:
                        document.documentElement.scrollHeight >
                        innerHeight + 1,
                    cellMinHeight: getComputedStyle(
                        document.querySelector(
                            "#task-calendar .fc-daygrid-day-frame",
                        ),
                    ).minHeight,
                    containerHeight: container.clientHeight,
                    gridHeight: grid.getBoundingClientRect().height,
                    rowSpread:
                        Math.max(...rowHeights) - Math.min(...rowHeights),
                    innerScroll: Array.from(
                        document.querySelectorAll("#task-calendar .fc-scroller"),
                    ).some(
                        (element) =>
                            element.scrollHeight > element.clientHeight,
                    ),
                };
            });

            // 900/800 use the normal density; 600 drops to the 48px floor
            // tier. Every height keeps the whole grid in the viewport.
            expect(layout.cellMinHeight).toBe(
                height >= 800 ? "88px" : "48px",
            );
            expect(layout.rowSpread).toBeLessThanOrEqual(1);
            expect(
                Math.abs(layout.gridHeight - layout.containerHeight),
            ).toBeLessThanOrEqual(1);
            expect(layout.innerScroll).toBe(false);
            expect(layout.pageScrolls).toBe(false);
        }).toPass();
    }
});

test("resizes the month grid when the command surface height changes", async ({
    page,
}) => {
    await page.clock.install({
        time: new Date("2026-08-01T12:00:00-07:00"),
    });
    await page.setViewportSize({ width: 768, height: 900 });
    await signInAndOpenCalendar(page);

    const measure = () =>
        page.evaluate(() => ({
            filterHeight: document
                .querySelector("[data-calendar-filter-bar]")
                .getBoundingClientRect().height,
            containerHeight: document
                .querySelector("#calendar-container")
                .clientHeight,
            gridHeight: document
                .querySelector("#task-calendar .fc-daygrid")
                .getBoundingClientRect().height,
        }));

    const before = await measure();
    // Tablets now keep the filter bar on one row, so grow its minimum height
    // to simulate a command-surface height change without a viewport resize.
    await page
        .locator("[data-calendar-filter-bar]")
        .evaluate((element) => {
            element.style.minHeight = "60px";
        });
    await expect(async () => {
        const after = await measure();
        expect(after.filterHeight).toBeGreaterThan(before.filterHeight);
        expect(
            Math.abs(after.gridHeight - after.containerHeight),
        ).toBeLessThanOrEqual(1);
    }).toPass();
});

test("renders the normal calendar at 1279px without an unsupported card", async ({
    page,
}) => {
    await page.setViewportSize({ width: 1279, height: 800 });
    await signInAndOpenCalendar(page);

    await expect(page.locator("#task-calendar .fc-daygrid")).toBeVisible();
    await expect(page.locator("[data-calendar-filter-bar]")).toBeVisible();
    await expect(
        page.getByText("Calendar view requires a desktop screen"),
    ).toHaveCount(0);
});

test("preserves mobile calendar layout at 639px", async ({ page }) => {
    await page.clock.install({
        time: new Date("2026-08-01T12:00:00-07:00"),
    });
    await page.setViewportSize({ width: 639, height: 800 });
    await seedAndOpenCalendar(page, [
        {
            title: "Mobile dot task",
            deadline: "2026-08-06T10:00:00-07:00",
        },
    ]);

    await expect(
        page.locator("#task-calendar .fc-daygrid-day .fc-dot-event"),
    ).toBeVisible();
    await expect(page.locator("[data-calendar-day-list]")).toBeVisible();
    await expect(page.locator("[data-calendar-filter-bar]")).toBeHidden();
    await expect(
        page.locator("[data-calendar-filter-toggle]"),
    ).toBeVisible();

    const layout = await page.evaluate(() => ({
        height: Alpine.$data(
            document.querySelector("#task-calendar")?.closest("[x-data]"),
        ).calendar.getOption("height"),
        cellMinHeight: getComputedStyle(
            document.querySelector("#task-calendar .fc-daygrid-day-frame"),
        ).minHeight,
        pageScrolls:
            document.documentElement.scrollHeight > innerHeight + 1,
    }));

    expect(layout.height).toBe("auto");
    expect(layout.cellMinHeight).toBe("44px");
});
