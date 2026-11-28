import { expect, test, type Page } from "@playwright/test";
import { waitForCalendarIdle } from "./support/calendar";
import { seedAndOpenCalendar, type SeedTask } from "./support/seed";

/**
 * Month-view fit contract (requirements §4.7 "Height"):
 * - Every width from 640px, 500px tall or more: the whole month fits the
 *   viewport with the same grid layout (tablet and desktop are identical).
 * - Below those bounds the page may scroll; the month view itself never
 *   scrolls (no second scroll area).
 * Every viewport keeps six equal week rows, even when one day holds 3+
 * events (fit-based folding, always `dayMaxEvents: true` above 639px).
 */
const FIT_VIEWPORTS = [
    { width: 1440, height: 900 },
    { width: 1440, height: 800 },
    { width: 1440, height: 700 },
    { width: 1440, height: 600 },
    { width: 1440, height: 500 },
    { width: 1280, height: 720 },
    { width: 1024, height: 768 },
    { width: 1024, height: 600 },
    { width: 1023, height: 500 },
    { width: 768, height: 600 },
    { width: 768, height: 500 },
    { width: 768, height: 1024 },
    { width: 640, height: 500 },
] as const;

const DATE_EVENT_OVERLAP_VIEWPORTS = [
    { width: 640, height: 400 },
    { width: 640, height: 600 },
    { width: 640, height: 800 },
    { width: 900, height: 400 },
    { width: 900, height: 600 },
    { width: 900, height: 800 },
    { width: 901, height: 400 },
    { width: 901, height: 600 },
    { width: 901, height: 800 },
    { width: 1024, height: 400 },
    { width: 1024, height: 600 },
    { width: 1024, height: 800 },
    { width: 1440, height: 400 },
    { width: 1440, height: 600 },
    { width: 1440, height: 800 },
] as const;

// 8 events on one day force the fit-based fold to render "+N more" at every
// tier, including the tall 88px cells.
const TASKS: SeedTask[] = [
    { title: "Fit task A", deadline: "2026-10-06T08:00:00-07:00" },
    { title: "Fit task B", deadline: "2026-10-06T09:00:00-07:00" },
    { title: "Fit task C", deadline: "2026-10-06T10:00:00-07:00" },
    { title: "Fit task D", deadline: "2026-10-06T11:00:00-07:00" },
    { title: "Fit task E", deadline: "2026-10-06T12:00:00-07:00" },
    { title: "Fit task F", deadline: "2026-10-06T13:00:00-07:00" },
    { title: "Fit task G", deadline: "2026-10-06T14:00:00-07:00" },
    { title: "Fit task H", deadline: "2026-10-06T15:00:00-07:00" },
    { title: "Fit task I", deadline: "2026-10-13T09:00:00-07:00" },
];

async function findDateEventOverlaps(page: Page) {
    return page.evaluate(() =>
        Array.from(
            document.querySelectorAll("#task-calendar .fc-daygrid-day"),
        ).flatMap((cell) => {
            const dateNumber = cell.querySelector(".fc-daygrid-day-number");
            if (!dateNumber) return [];

            const numberRect = dateNumber.getBoundingClientRect();
            return Array.from(
                cell.querySelectorAll(
                    ".fc-daygrid-event, .fc-daygrid-more-link",
                ),
            ).flatMap((event) => {
                const eventRect = event.getBoundingClientRect();
                if (
                    numberRect.left >= eventRect.right ||
                    numberRect.right <= eventRect.left ||
                    numberRect.top >= eventRect.bottom ||
                    numberRect.bottom <= eventRect.top
                ) {
                    return [];
                }

                return [
                    {
                        date: cell.getAttribute("data-date"),
                        number: {
                            top: numberRect.top,
                            bottom: numberRect.bottom,
                        },
                        event: {
                            selector:
                                event.classList.contains("fc-daygrid-more-link")
                                    ? "+N more"
                                    : "event",
                            top: eventRect.top,
                            bottom: eventRect.bottom,
                        },
                    },
                ];
            });
        }),
    );
}

type MonthMetrics = {
    viewportWidth: number;
    viewportHeight: number;
    pageScrolls: boolean;
    scrollHeight: number;
    gridBottom: number;
    containerBottom: number;
    commandHeight: number;
    chromeToFirstRow: number;
    rowHeights: number[];
    rowSpread: number;
    cellHeight: number;
    cellMinHeight: string;
    innerScroll: boolean;
    moreLinkVisible: boolean;
    shellBorderWidth: number;
    shellPaddingTop: number;
};

async function measureMonth(page: Page): Promise<MonthMetrics> {
    return page.evaluate(() => {
        const cells = Array.from(
            document.querySelectorAll("#task-calendar .fc-daygrid-day"),
        );
        const rows = Array.from(
            document.querySelectorAll(
                "#task-calendar .fc-daygrid-body > table > tbody > tr",
            ),
        );
        const rowHeights = rows.map(
            (row) => Math.round(row.getBoundingClientRect().height * 100) / 100,
        );
        const frame = document.querySelector(
            "#task-calendar .fc-daygrid-day-frame",
        );
        const shell = document.querySelector("#calendar-view-shell");
        const shellStyle = getComputedStyle(shell);

        return {
            viewportWidth: window.innerWidth,
            viewportHeight: window.innerHeight,
            pageScrolls:
                document.documentElement.scrollHeight >
                window.innerHeight + 1,
            scrollHeight: document.documentElement.scrollHeight,
            gridBottom: Math.max(
                ...cells.map((cell) => cell.getBoundingClientRect().bottom),
            ),
            containerBottom: document
                .querySelector("#calendar-container")
                .getBoundingClientRect().bottom,
            commandHeight: document
                .querySelector("#calendar-command-surface")
                .getBoundingClientRect().height,
            chromeToFirstRow: rows[0].getBoundingClientRect().top,
            rowHeights,
            rowSpread:
                Math.max(...rowHeights) - Math.min(...rowHeights),
            cellHeight:
                Math.round(
                    cells[0].getBoundingClientRect().height * 100,
                ) / 100,
            cellMinHeight: getComputedStyle(frame).minHeight,
            innerScroll: Array.from(
                document.querySelectorAll("#task-calendar .fc-scroller"),
            ).some(
                (element) =>
                    element.scrollHeight > element.clientHeight + 1,
            ),
            moreLinkVisible: Boolean(
                document.querySelector(
                    '#task-calendar .fc-daygrid-day[data-date="2026-10-06"] .fc-daygrid-more-link',
                ),
            ),
            shellBorderWidth: Number.parseFloat(shellStyle.borderTopWidth),
            shellPaddingTop: Number.parseFloat(shellStyle.paddingTop),
        };
    });
}

function expectTierMinHeight(height: number, minHeight: string) {
    const expected = height >= 800 ? "88px" : height >= 650 ? "70px" : "48px";
    expect(minHeight).toBe(expected);
}

test("fits the month grid at the guaranteed viewports", async ({ page }) => {
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    await seedAndOpenCalendar(page, TASKS);

    for (const viewport of FIT_VIEWPORTS) {
        await page.setViewportSize(viewport);
        await expect(
            page.locator("#task-calendar .fc-daygrid"),
        ).toBeVisible();
        // Let FullCalendar's updateSize pass (command surface observer and
        // window resize) settle before measuring.
        await page.waitForTimeout(150);

        const metrics = await measureMonth(page);
        // Report the measured chrome and cell height for the task record.
        console.log(
            `[month-fit] ${viewport.width}x${viewport.height} ` +
                `chrome=${metrics.chromeToFirstRow.toFixed(1)} ` +
                `cell=${metrics.cellHeight.toFixed(1)} ` +
                `min=${metrics.cellMinHeight} ` +
                `rows=${metrics.rowHeights.join(",")} ` +
                `command=${metrics.commandHeight.toFixed(1)}`,
        );

        expectTierMinHeight(viewport.height, metrics.cellMinHeight);
        // The whole grid ends inside the viewport.
        expect(
            metrics.gridBottom,
            `grid bottom at ${viewport.width}x${viewport.height}`,
        ).toBeLessThanOrEqual(viewport.height + 1);
        expect(
            metrics.gridBottom,
            `grid vs container at ${viewport.width}x${viewport.height}`,
        ).toBeLessThanOrEqual(metrics.containerBottom + 1);
        // No page scroll and no inner scroll area.
        expect(
            metrics.pageScrolls,
            `page scroll at ${viewport.width}x${viewport.height}`,
        ).toBe(false);
        expect(
            metrics.innerScroll,
            `inner scroll at ${viewport.width}x${viewport.height}`,
        ).toBe(false);
        // Six equal rows even with a 4-event day.
        expect(
            metrics.rowHeights.length,
            `row count at ${viewport.width}x${viewport.height}`,
        ).toBe(6);
        expect(
            metrics.rowSpread,
            `row spread at ${viewport.width}x${viewport.height}`,
        ).toBeLessThanOrEqual(1);
        expect(
            metrics.moreLinkVisible,
            `+N more at ${viewport.width}x${viewport.height}`,
        ).toBe(true);

        await page.screenshot({
            path: `test-results/calendar-month-fit-${viewport.width}x${viewport.height}.png`,
        });
    }
});

test("keeps month events below date numbers across desktop and tablet sizes", async ({
    page,
}) => {
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    await seedAndOpenCalendar(page, TASKS);

    for (const viewport of DATE_EVENT_OVERLAP_VIEWPORTS) {
        await page.setViewportSize(viewport);
        await expect(
            page.locator("#task-calendar .fc-daygrid"),
        ).toBeVisible();
        await page.waitForTimeout(150);

        const overlaps = await findDateEventOverlaps(page);
        expect(
            overlaps,
            `date number/event overlap at ${viewport.width}x${viewport.height}`,
        ).toEqual([]);
        await expect(
            page.locator(
                '#task-calendar .fc-daygrid-day[data-date="2026-10-06"] .fc-daygrid-more-link',
            ),
            `+N more at ${viewport.width}x${viewport.height}`,
        ).toBeVisible();
    }
});

test("keeps the shared main area free of padding across supported widths", async ({
    page,
}) => {
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    await seedAndOpenCalendar(page, []);

    for (const width of [320, 768, 1440]) {
        await page.setViewportSize({ width, height: 800 });
        await expect
            .poll(() =>
                page.locator("#calendar-view-shell")
                    .locator("xpath=../../..")
                    .evaluate((main) => {
                        const style = getComputedStyle(main);
                        return [
                            style.paddingTop,
                            style.paddingRight,
                            style.paddingBottom,
                            style.paddingLeft,
                        ];
                    }),
            )
            .toEqual(["0px", "0px", "0px", "0px"]);
    }
});

test("page-scrolls below the 48px cell floor without an inner scrollbar", async ({
    page,
}) => {
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    await seedAndOpenCalendar(page, TASKS);
    await page.setViewportSize({ width: 1440, height: 450 });
    await page.waitForTimeout(150);

    const metrics = await measureMonth(page);
    console.log(
        `[month-fit] 1440x450 chrome=${metrics.chromeToFirstRow.toFixed(1)} ` +
            `cell=${metrics.cellHeight.toFixed(1)} ` +
            `min=${metrics.cellMinHeight} scrollHeight=${metrics.scrollHeight}`,
    );

    expect(metrics.cellMinHeight).toBe("48px");
    expect(metrics.pageScrolls).toBe(true);
    expect(metrics.innerScroll).toBe(false);
    expect(metrics.rowSpread).toBeLessThanOrEqual(1);
    expect(metrics.cellHeight).toBeGreaterThanOrEqual(47);
});

test("follows a filter bar height change without a viewport resize", async ({
    page,
}) => {
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    await page.setViewportSize({ width: 1024, height: 800 });
    await seedAndOpenCalendar(page, TASKS);

    const before = await measureMonth(page);
    const filterBar = page.locator("[data-calendar-filter-bar]");

    // Product interaction: activating a filter renders Clear Filters and
    // re-renders the bar through Livewire. The grid must stay fitted.
    await page
        .locator("[data-calendar-filter-bar] select")
        .first()
        .selectOption("high");
    await waitForCalendarIdle(page);
    await expect(
        filterBar.getByRole("button", { name: "Clear Filters" }),
    ).toBeVisible();

    const filtered = await measureMonth(page);
    expect(filtered.gridBottom).toBeLessThanOrEqual(
        filtered.containerBottom + 1,
    );
    expect(filtered.pageScrolls).toBe(false);
    expect(filtered.innerScroll).toBe(false);

    // Height change with no viewport resize: at 1024px the filters and
    // legend already share one row, so shrinking the bar's vertical padding
    // stands in for the old wrapped-row height change. Only the command-
    // surface observer can notice this, and updateSize() must give the freed
    // height to the week rows.
    const filterHeightBefore = await filterBar.evaluate(
        (element) => element.getBoundingClientRect().height,
    );
    await filterBar.evaluate((element) => {
        element.style.paddingBlock = "0px";
    });
    await expect
        .poll(() =>
            filterBar.evaluate(
                (element) => element.getBoundingClientRect().height,
            ),
        )
        .toBeLessThan(filterHeightBefore);
    await expect
        .poll(async () => (await measureMonth(page)).cellHeight)
        .toBeGreaterThan(before.cellHeight);

    const after = await measureMonth(page);
    expect(after.commandHeight).toBeLessThan(before.commandHeight);
    expect(after.gridBottom).toBeLessThanOrEqual(
        after.containerBottom + 1,
    );
    expect(after.gridBottom).toBeLessThanOrEqual(801);
    expect(after.pageScrolls).toBe(false);
    expect(after.innerScroll).toBe(false);
});

test("stacks the desktop month toolbar, filters, and calendar in three rows", async ({
    page,
}) => {
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    await page.setViewportSize({ width: 1440, height: 800 });
    await seedAndOpenCalendar(page, TASKS);

    for (const viewport of [
        { width: 1024, height: 768 },
        { width: 1440, height: 800 },
    ]) {
        await page.setViewportSize(viewport);
        await page.waitForTimeout(150);

        const frames = await page.evaluate(() => {
            const surfaces = [
                "#calendar-view-shell",
                "#calendar-command-surface",
                "#calendar-controls",
                "[data-calendar-filter-bar]",
                "#calendar-container",
            ].map((selector) => {
                const element = document.querySelector(selector);
                const style = getComputedStyle(element);
                const bounds = element.getBoundingClientRect();
                return {
                    selector,
                    borderTopWidth: Number.parseFloat(style.borderTopWidth),
                    paddingTop: Number.parseFloat(style.paddingTop),
                    top: bounds.top,
                    bottom: bounds.bottom,
                };
            });

            return { surfaces };
        });

        const [shell, commandSurface, toolbar, filterBar, container] =
            frames.surfaces;

        // The page-level shell and shared command wrapper are not cards...
        expect(shell.borderTopWidth).toBe(0);
        expect(shell.paddingTop).toBe(0);
        expect(commandSurface.borderTopWidth).toBe(0);
        // ...the toolbar, filters/legend, and calendar each occupy their own
        // vertically ordered row and bordered surface.
        expect(toolbar.borderTopWidth).toBe(1);
        expect(filterBar.borderTopWidth).toBe(1);
        expect(container.borderTopWidth).toBe(1);
        expect(toolbar.bottom).toBeLessThanOrEqual(filterBar.top);
        expect(filterBar.bottom).toBeLessThanOrEqual(container.top);

        await page.screenshot({
            path: `test-results/calendar-desktop-month-${viewport.width}x${viewport.height}.png`,
        });
    }
});
