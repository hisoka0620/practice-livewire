import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { signInAndOpenCalendar } from "./support/calendar";

test("keeps calendar controls usable across viewport widths", async ({
    page,
}) => {
    await signInAndOpenCalendar(page);

    const calendar = page.locator("#task-calendar .fc-daygrid");

    const minimumDayCellWidths = new Map([
        [320, 40],
        [390, 49],
        [640, 75],
        [768, 90],
        [1280, 125],
        [1440, 125],
    ]);

    for (const width of minimumDayCellWidths.keys()) {
        await page.setViewportSize({ width, height: 900 });
        await expect(calendar).toBeVisible();
        await expect
            .poll(() =>
                page
                    .locator("#task-calendar .fc-daygrid-day")
                    .first()
                    .evaluate((cell) => cell.getBoundingClientRect().width),
            )
            .toBeGreaterThanOrEqual(minimumDayCellWidths.get(width));

        const layout = await page.evaluate(() => {
            const intersects = (first, second) =>
                first.left < second.right - 1 &&
                first.right > second.left + 1 &&
                first.top < second.bottom - 1 &&
                first.bottom > second.top + 1;
            const rect = (element) => {
                const { left, right, top, bottom } =
                    element.getBoundingClientRect();
                return { left, right, top, bottom };
            };
            // The command bar (#calendar-controls) merges the old controls
            // and the FullCalendar toolbar, so one overlap/overflow pass
            // covers both
            const controls = document.querySelector("#calendar-controls");
            const controlBounds = rect(controls);
            const controlRects = [
                ...controls.querySelectorAll(
                    "[data-calendar-nav], [data-calendar-date-picker], [data-calendar-period], [data-calendar-view], [data-calendar-filter-toggle]",
                ),
            ]
                .filter((element) => element.getClientRects().length > 0)
                .map(rect);

            return {
                horizontalOverflow:
                    document.documentElement.scrollWidth > window.innerWidth,
                controlsOverflow: controlRects.some(
                    (box) =>
                        box.left < controlBounds.left ||
                        box.right > controlBounds.right,
                ),
                controlsOverlap: controlRects.some((box, index) =>
                    controlRects
                        .slice(index + 1)
                        .some((other) => intersects(box, other)),
                ),
                controlsOverflowX: controls.scrollWidth > controls.clientWidth,
                dayCellWidth: document
                    .querySelector("#task-calendar .fc-daygrid-day")
                    .getBoundingClientRect().width,
            };
        });

        expect(layout.horizontalOverflow, `viewport width ${width}`).toBe(
            false,
        );
        expect(layout.controlsOverflow, `viewport width ${width}`).toBe(false);
        expect(layout.controlsOverlap, `viewport width ${width}`).toBe(false);
        expect(layout.controlsOverflowX, `viewport width ${width}`).toBe(false);
        expect(
            layout.dayCellWidth,
            `day cell width at ${width}px`,
        ).toBeGreaterThanOrEqual(minimumDayCellWidths.get(width));

        const toolbar = await page.evaluate(() => {
            const controls = document.querySelector("#calendar-controls");
            const leftControls = [
                controls.querySelector('[data-calendar-nav="prev"]'),
                controls.querySelector('[data-calendar-nav="next"]'),
                controls.querySelector('[data-calendar-nav="today"]'),
                controls.querySelector("[data-calendar-date-picker]"),
            ];
            const rightControls = [
                controls.querySelector(
                    '[data-calendar-view="dayGridMonth"]',
                ),
                controls.querySelector(
                    '[data-calendar-view="timeGridWeek"]',
                ),
                controls.querySelector("[data-calendar-filter-toggle]"),
            ];
            const bounds = (element) => {
                const { left, right, top, bottom, height } =
                    element.getBoundingClientRect();
                return { left, right, top, bottom, height };
            };
            const fontSize = (selector) =>
                getComputedStyle(controls.querySelector(selector))
                    .fontSize;
            const gridRow = (element) =>
                getComputedStyle(element).gridRowStart;
            const title = controls.querySelector("[data-calendar-period]");
            const titleBounds = bounds(title);
            const controlsBounds = bounds(controls);
            const filterButton = controls.querySelector(
                "[data-calendar-filter-toggle]",
            );

            // The title mirrors calendar.view.title; below md the nav group
            // and the picker (and the toggle and the filter) stack in
            // separate grid rows sharing the same left edge, so ordering is
            // asserted only between controls of the same visual row
            const orderWithinRowsPreserved = (elements) =>
                elements.every((element, index) => {
                    if (index === 0) {
                        return true;
                    }
                    const first = bounds(elements[index - 1]);
                    const second = bounds(element);
                    if (Math.abs(first.top - second.top) > 2) {
                        return true; // stacked rows, not a left-to-right pair
                    }
                    return first.right <= second.left;
                });

            return {
                viewportWidth: window.innerWidth,
                gridColumns: getComputedStyle(controls).gridTemplateColumns,
                titleGridRow: gridRow(title),
                // Nav group and view toggle group are the grid items up top;
                // picker and filter own their grid slots on mobile
                navGridRow: gridRow(leftControls[0].parentElement),
                toggleGridRow: gridRow(rightControls[0].parentElement),
                pickerGridRow: gridRow(leftControls[3]),
                filterGridRow: gridRow(rightControls[2].parentElement),
                filterLabelDisplay: getComputedStyle(
                    filterButton.querySelector("span"),
                ).display,
                leftPositions: [
                    ...leftControls,
                    ...rightControls,
                ].map((element) => bounds(element).left),
                leftOrderIsPreserved: orderWithinRowsPreserved(leftControls),
                rightOrderIsPreserved:
                    orderWithinRowsPreserved(rightControls),
                titleCentered:
                    Math.abs(
                        (titleBounds.left + titleBounds.right) / 2 -
                            (controlsBounds.left + controlsBounds.right) / 2,
                    ) <= 1,
                titleTop: titleBounds.top,
                gridColumnCount: getComputedStyle(controls)
                    .gridTemplateColumns.split(" ").length,
                controlHeights: [
                    bounds(leftControls[0]).height,
                    bounds(leftControls[2]).height,
                    bounds(leftControls[3]).height,
                    bounds(rightControls[2]).height,
                ],
                actionFontSizes: [
                    fontSize('[data-calendar-nav="today"]'),
                    fontSize("[data-calendar-toolbar-date]"),
                    fontSize('[data-calendar-view="dayGridMonth"]'),
                    fontSize("[data-calendar-filter-toggle]"),
                ],
                periodFontSize: fontSize("[data-calendar-period]"),
            };
        });

        expect(toolbar.leftOrderIsPreserved).toBe(true);
        expect(toolbar.rightOrderIsPreserved).toBe(true);
        expect(toolbar.titleCentered).toBe(true);
        expect(toolbar.titleGridRow).toBe("1");
        expect(toolbar.gridColumnCount).toBe(5);
        if (width >= 1440) {
            expect(toolbar.navGridRow).toBe("1");
            expect(toolbar.toggleGridRow).toBe("1");
            expect(toolbar.pickerGridRow).toBe("1");
            expect(toolbar.filterGridRow).toBe("1");
            expect(Math.max(...toolbar.controlHeights)).toBeLessThanOrEqual(
                Math.min(...toolbar.controlHeights) + 1,
            );
            expect(new Set(toolbar.actionFontSizes).size).toBe(1);
            expect(parseFloat(toolbar.periodFontSize)).toBeGreaterThan(
                parseFloat(toolbar.actionFontSizes[0]),
            );
        } else if (width >= 768) {
            expect(toolbar.navGridRow).toBe("2");
            expect(toolbar.toggleGridRow).toBe("2");
            expect(toolbar.pickerGridRow).toBe("2");
            expect(toolbar.filterGridRow).toBe("2");
            expect(toolbar.filterLabelDisplay).not.toBe("none");
            expect(Math.max(...toolbar.controlHeights)).toBeLessThanOrEqual(
                Math.min(...toolbar.controlHeights) + 1,
            );
            expect(new Set(toolbar.actionFontSizes).size).toBe(1);
            expect(parseFloat(toolbar.periodFontSize)).toBeGreaterThan(
                parseFloat(toolbar.actionFontSizes[0]),
            );
        } else {
            expect(toolbar.navGridRow).toBe("2");
            expect(toolbar.toggleGridRow).toBe("2");
            expect(toolbar.pickerGridRow).toBe("3");
            expect(toolbar.filterGridRow).toBe("3");
            // Filter is icon-only below md
            expect(toolbar.filterLabelDisplay).toBe("none");
        }
    }
});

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
    // week rows", not a fixed container height. Rows sit above the calibrated
    // 104px frame minimum with only sub-pixel rounding left, so allow the
    // ±1px a table row layout produces while forbidding the visible spread
    // (~31px between event and empty weeks) that this calibration removes.
    expect(mobileSize.minCellHeight).toBe("104px");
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

        await event.locator(".fc-event-title").click();
        const editDialog = page.getByRole("dialog");
        await expect(editDialog.getByLabel("Title")).toHaveValue(
            "Timezone boundary task",
        );
        await editDialog.getByRole("button", { name: "Close modal" }).click();
    }

    await page.setViewportSize({ width: 1280, height: 900 });
    const desktopSize = await page.evaluate(() => ({
        containerHeight: document
            .querySelector("#calendar-container")
            .getBoundingClientRect().height,
        minCellHeight: getComputedStyle(
            document.querySelector("#task-calendar .fc-daygrid-day-frame"),
        ).minHeight,
    }));

    expect(desktopSize.containerHeight).toBe(860);
    expect(desktopSize.minCellHeight).toBe("120px");
});

test("adapts calendar density to short viewports without clipping the month", async ({
    page,
}) => {
    await page.clock.install({
        time: new Date("2026-08-01T12:00:00-07:00"),
    });
    await signInAndOpenCalendar(page);

    const dayCells = page.locator("#task-calendar .fc-daygrid-day");
    const toolbar = page.locator("#calendar-controls");

    for (const viewport of [
        {
            width: 844,
            height: 390,
            // Short-but-wide screens keep the base 120px minimum: they render
            // the event time label, which lifts the content floor to ~115px,
            // so 104px would leave event weeks taller than empty weeks.
            expectedCellHeight: "120px",
        },
        {
            width: 1024,
            height: 600,
            expectedCellHeight: "120px",
        },
        {
            width: 1280,
            height: 900,
            expectedCellHeight: "120px",
        },
    ]) {
        await page.setViewportSize({
            width: viewport.width,
            height: viewport.height,
        });
        await expect(dayCells).toHaveCount(42);
        await expect(toolbar).toBeVisible();
        await expect(
            page.locator('#task-calendar [data-date="2026-08-31"]'),
        ).toBeVisible();

        // Same sidebar-settle retry as the date picker synchronization test:
        // Flux's sidebar relayouts asynchronously right after a viewport
        // resize and momentarily pinches the main column (measured 64px wide
        // mid-transition), so a single-shot evaluate can catch the transient
        // and fail spuriously. A persistent layout regression still fails
        // via the toPass timeout.
        await expect(async () => {
            const layout = await page.evaluate(() => {
                const calendarContainer = document.querySelector(
                    "#calendar-container",
                );
                const calendar = document.querySelector("#task-calendar");
                const toolbarElement = document.querySelector(
                    "#calendar-controls",
                );
                const grid = document.querySelector("#task-calendar .fc-daygrid");
                const dayFrame = document.querySelector(
                    "#task-calendar .fc-daygrid-day-frame",
                );
                const containerBounds = calendarContainer.getBoundingClientRect();
                const gridBounds = grid.getBoundingClientRect();

                return {
                    containerHeight: containerBounds.height,
                    cellMinHeight: getComputedStyle(dayFrame).minHeight,
                    gridFitsContainer:
                        gridBounds.bottom <= containerBounds.bottom + 1,
                    toolbarFitsCalendar:
                        toolbarElement.scrollWidth <=
                        toolbarElement.clientWidth,
                    calendarFitsContainer:
                        calendar.scrollWidth <= calendar.clientWidth,
                    horizontalOverflow:
                        document.documentElement.scrollWidth >
                        window.innerWidth,
                    pageCanScroll:
                        document.documentElement.scrollHeight >
                        window.innerHeight,
                    // The calendar's Alpine component receives the user id as a
                    // second x-data argument now, so match the argument-agnostic
                    // root instead of the literal x-data attribute value
                    calendarHeight: Alpine.$data(
                        document
                            .querySelector("#task-calendar")
                            ?.closest("[x-data]"),
                    ).calendar.getOption("height"),
                    internalVerticalOverflow: Array.from(
                        calendar.querySelectorAll(".fc-scroller"),
                    ).some((scroller) =>
                        scroller.scrollHeight > scroller.clientHeight + 1,
                    ),
                };
            });

            expect(layout.cellMinHeight).toBe(viewport.expectedCellHeight);
            expect(layout.gridFitsContainer).toBe(true);
            expect(layout.toolbarFitsCalendar).toBe(true);
            expect(layout.calendarFitsContainer).toBe(true);
            expect(layout.horizontalOverflow).toBe(false);

            if (viewport.height <= 640) {
                expect(layout.calendarHeight).toBe("auto");
                expect(layout.internalVerticalOverflow).toBe(false);
                expect(layout.pageCanScroll).toBe(true);
                await page
                    .locator('#task-calendar [data-date="2026-08-31"]')
                    .scrollIntoViewIfNeeded();
                await expect(
                    page.locator('#task-calendar [data-date="2026-08-31"]'),
                ).toBeInViewport();
            } else {
                expect(layout.calendarHeight).toBe("100%");
                expect(layout.containerHeight).toBe(860);
            }
        }).toPass();
    }

    const getCalendarHeight = () =>
        page.evaluate(() =>
            // Match the argument-agnostic root (the x-data attribute carries
            // the user id as a second argument now)
            Alpine.$data(
                document.querySelector("#task-calendar")?.closest("[x-data]"),
            ).calendar.getOption("height"),
        );

    await page.setViewportSize({ width: 1280, height: 640 });
    await expect.poll(getCalendarHeight).toBe("auto");
    await expect
        .poll(() =>
            page.locator("#task-calendar .fc-scroller").evaluateAll((elements) =>
                elements.some(
                    (element) =>
                        element.scrollHeight > element.clientHeight + 1,
                ),
            ),
        )
        .toBe(false);

    await page.setViewportSize({ width: 1280, height: 641 });
    await expect.poll(getCalendarHeight).toBe("100%");
    await expect
        .poll(() =>
            page.locator("#calendar-container").evaluate(
                (element) => element.getBoundingClientRect().height,
            ),
        )
        .toBe(860);

    await page.setViewportSize({ width: 1280, height: 640 });
    await expect.poll(getCalendarHeight).toBe("auto");
    await expect
        .poll(() =>
            page.locator("#task-calendar .fc-scroller").evaluateAll((elements) =>
                elements.some(
                    (element) =>
                        element.scrollHeight > element.clientHeight + 1,
                ),
            ),
        )
        .toBe(false);
});

test("keeps mobile event titles on one line and preserves the full edit value", async ({
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    await signInAndOpenCalendar(page);

    const title =
        "A deliberately long mobile calendar title that should be truncated to one visible line";
    await page.getByRole("button", { name: "Create Task" }).click();
    const createDialog = page.getByRole("dialog");
    await createDialog.getByLabel("Title").fill(title);
    await createDialog.getByLabel("Deadline").fill("2026-10-20T10:00");
    const creation = page.waitForResponse((response) =>
        response.url().includes("/livewire/update"),
    );
    await createDialog.getByRole("button", { name: "Create" }).click();
    await creation;
    await expect(createDialog).toBeHidden();

    const event = page
        .locator('#task-calendar [data-date="2026-10-20"] .fc-event')
        .filter({ hasText: title });
    await expect(event).toBeVisible();
    const eventTitle = event.locator(".fc-event-title");
    for (const width of [320, 390, 639]) {
        await page.setViewportSize({ width, height: 844 });
        const titleLayout = await eventTitle.evaluate((element) => {
            const style = getComputedStyle(element);
            const customEvent = element.closest(".fc-custom-event");
            const priority = customEvent?.querySelector(".fc-priority-band");
            const actions = element
                .closest(".fc-custom-event")
                .querySelector(".fc-event-actions-trigger");
            const chip = element.closest(".fc-daygrid-event");
            const chipLeft = chip?.getBoundingClientRect().left;
            const strap = priority?.getBoundingClientRect();

            return {
                whiteSpace: style.whiteSpace,
                textOverflow: style.textOverflow,
                priorityDisplay: priority
                    ? getComputedStyle(priority).display
                    : "none",
                lineHeight: Number.parseFloat(style.lineHeight),
                height: element.getBoundingClientRect().height,
                titleWidth: element.clientWidth,
                titleScrollWidth: element.scrollWidth,
                badgeCount: element
                    .closest(".fc-custom-event")
                    .querySelectorAll(".fc-priority-badge").length,
                actionsDisplay: getComputedStyle(actions).display,
                chipLeft,
                strapLeft: strap?.left,
                strapRight: strap?.right,
                titleLeft: element.getBoundingClientRect().left,
            };
        });

        expect(titleLayout.whiteSpace, `title at ${width}px`).toBe("nowrap");
        expect(titleLayout.textOverflow).toBe("ellipsis");
        expect(titleLayout.priorityDisplay).not.toBe("none");
        expect(titleLayout.height).toBeLessThanOrEqual(
            titleLayout.lineHeight + 2.5,
        );
        expect(titleLayout.titleScrollWidth).toBeGreaterThan(
            titleLayout.titleWidth,
        );
        expect(titleLayout.badgeCount).toBe(0);
        // The in-cell ⋮ is hidden below 480px and always shown in the 480-639px band
        if (width <= 479) {
            expect(titleLayout.actionsDisplay).toBe("none");
            // The strap hugs the chip's left edge (chip border aside) ...
            expect(
                titleLayout.chipLeft - titleLayout.strapLeft,
                `strap offset at ${width}px`,
            ).toBeLessThan(1.5);
            // ... and the title starts right after it with no blank column
            expect(
                titleLayout.titleLeft - titleLayout.strapRight,
                `title gap after strap at ${width}px`,
            ).toBeLessThan(2.5);
        } else {
            expect(titleLayout.actionsDisplay).not.toBe("none");
        }
    }

    await eventTitle.click();
    const editDialog = page.getByRole("dialog");
    await expect(editDialog.getByLabel("Title")).toHaveValue(title);
});

test("preserves event title space at intermediate widths", async ({ page }) => {
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    await signInAndOpenCalendar(page);

    const shortTitle = "Planning";
    const longTitle =
        "A long calendar title for intermediate widths that should truncate without covering event controls";

    for (const title of [shortTitle, longTitle]) {
        await page.getByRole("button", { name: "Create Task" }).click();
        const dialog = page.getByRole("dialog");
        await dialog.getByLabel("Title").fill(title);
        await dialog.getByLabel("Deadline").fill("2026-10-20T10:00");
        const creation = page.waitForResponse((response) =>
            response.url().includes("/livewire/update"),
        );
        await dialog.getByRole("button", { name: "Create" }).click();
        await creation;
        await expect(dialog).toBeHidden();
    }

    const day = page.locator('#task-calendar [data-date="2026-10-20"]');
    const shortEvent = day.locator(".fc-event").filter({ hasText: shortTitle });
    const longEvent = day.locator(".fc-event").filter({ hasText: longTitle });

    for (const width of [640, 768, 900]) {
        await page.setViewportSize({ width, height: 900 });

        for (const event of [shortEvent, longEvent]) {
            await expect(event).toBeVisible();
            const layout = await event.evaluate((element) => {
                const title = element.querySelector(".fc-event-title");
                const priority = element.querySelector(".fc-priority-band");
                const actions = element.querySelector(
                    ".fc-event-actions-trigger",
                );
                const time = element.querySelector(".fc-event-time");
                const bounds = (node) => node.getBoundingClientRect();
                const intersects = (first, second) =>
                    first.left < second.right - 1 &&
                    first.right > second.left + 1 &&
                    first.top < second.bottom - 1 &&
                    first.bottom > second.top + 1;

                return {
                    titleWidth: title.clientWidth,
                    titleScrollWidth: title.scrollWidth,
                    titleTextOverflow: getComputedStyle(title).textOverflow,
                    titlePriorityOverlap: intersects(
                        bounds(title),
                        bounds(priority),
                    ),
                    titleActionsOverlap: intersects(
                        bounds(title),
                        bounds(actions),
                    ),
                    badgeCount:
                        element.querySelectorAll(".fc-priority-badge").length,
                    priorityDisplay: getComputedStyle(priority).display,
                    actionsDisplay: getComputedStyle(actions).display,
                    timeDisplay: getComputedStyle(time).display,
                };
            });

            expect(
                layout.titleWidth,
                `title width at ${width}px`,
            ).toBeGreaterThanOrEqual(30);
            expect(layout.titlePriorityOverlap).toBe(false);
            expect(layout.titleActionsOverlap).toBe(false);
            expect(layout.badgeCount).toBe(0);
            expect(layout.priorityDisplay).not.toBe("none");
            expect(layout.actionsDisplay).not.toBe("none");
            expect(layout.timeDisplay).toBe("none");

            if (event === longEvent) {
                expect(layout.titleScrollWidth).toBeGreaterThan(
                    layout.titleWidth,
                );
                expect(layout.titleTextOverflow).toBe("ellipsis");
            }
        }
    }

    await page.setViewportSize({ width: 640, height: 900 });
    await longEvent.hover();
    await expect(longEvent.locator(".fc-event-actions-trigger")).toHaveCSS(
        "opacity",
        "1",
    );

    await page.setViewportSize({ width: 1280, height: 900 });
    await expect(longEvent.locator(".fc-event-time")).not.toHaveCSS(
        "display",
        "none",
    );
    await longEvent.hover();
    await expect(longEvent.locator(".fc-event-time")).toBeVisible();
    await expect(longEvent.locator(".fc-event-title")).toHaveText(longTitle);
    await expect(longEvent.locator(".fc-event-actions-trigger")).toHaveCSS(
        "opacity",
        "1",
    );

    const desktopLayout = await longEvent.evaluate((element) => {
        const title = element.querySelector(".fc-event-title");
        const priority = element.querySelector(".fc-priority-band");
        const actions = element.querySelector(".fc-event-actions-trigger");
        const bounds = (node) => node.getBoundingClientRect();
        const intersects = (first, second) =>
            first.left < second.right - 1 &&
            first.right > second.left + 1 &&
            first.top < second.bottom - 1 &&
            first.bottom > second.top + 1;

        return {
            titleWidth: title.clientWidth,
            titlePriorityOverlap: intersects(bounds(title), bounds(priority)),
            titleActionsOverlap: intersects(bounds(title), bounds(actions)),
        };
    });
    expect(desktopLayout.titlePriorityOverlap).toBe(false);
    expect(desktopLayout.titleActionsOverlap).toBe(false);

    await longEvent.locator(".fc-event-title").click();
    await expect(page.getByRole("dialog").getByLabel("Title")).toHaveValue(
        longTitle,
    );
});

test.describe("dense mobile month calendar", () => {
    test.use({
        viewport: { width: 320, height: 844 },
        isMobile: true,
        hasTouch: true,
    });

    test("keeps all events reachable through the scrollable more popover", async ({
        page,
    }) => {
        await page.clock.install({
            time: new Date("2026-10-01T12:00:00-07:00"),
        });
        await signInAndOpenCalendar(page);

        const longTitle =
            "A deliberately long mobile calendar event title that should truncate on one visible line";
        // Sep 28 instead of Oct 1: Oct 1 is the seeded day the timezone specs
        // drag around, and two workers mutating one day's task list in
        // parallel made the drag race (the source event vanished into the
        // more popover mid-test). Sep 28 sits in the same month-grid week row
        // as Oct 1, so the popover geometry below stays calibrated.
        const titles = [
            "Dense mobile event one",
            "Dense mobile event two",
            "Dense mobile event three",
            "Dense mobile event four",
            "Dense mobile event five",
            "Dense mobile event six",
            "Dense mobile event seven",
            "Dense mobile event eight",
            "Dense mobile event nine",
            "Dense mobile event ten",
            "Dense mobile event eleven",
            "Dense mobile event twelve",
            "Dense mobile event thirteen",
            "Dense mobile event fourteen",
            "Dense mobile event fifteen",
            "Dense mobile event sixteen",
            "Dense mobile event seventeen",
            "Dense mobile event eighteen",
            longTitle,
        ];

        for (const title of titles) {
            await page.getByRole("button", { name: "Create Task" }).click();
            const dialog = page.getByRole("dialog");
            await dialog.getByLabel("Title").fill(title);
            await dialog.getByLabel("Deadline").fill("2026-09-28T10:00");
            const creation = page.waitForResponse((response) =>
                response.url().includes("/livewire/update"),
            );
            await dialog.getByRole("button", { name: "Create" }).click();
            await creation;
            await expect(dialog).toBeHidden();
        }

        const day = page.locator(
            '#task-calendar .fc-daygrid-day[data-date="2026-09-28"]',
        );
        const moreLink = day.locator(".fc-daygrid-more-link");

        for (const width of [320, 390, 479]) {
            await page.setViewportSize({ width, height: 844 });
            const visibleEvent = day.locator(".fc-event:visible").first();
            await expect(visibleEvent).toBeVisible();
            await expect(page.locator(".fc-priority-badge")).toHaveCount(0);
            await expect(moreLink).toBeVisible();

            // The " more" label must be a real <span> (string content is escaped
            // text for FullCalendar, so the HTML form is required), and a
            // container query on the link's row wrapper (.fc-daygrid-day-bottom)
            // hides it while the row (< 65px) cannot fit the widest realistic
            // label ("+99 more", ~63.5px)
            const moreLinkHtml = await moreLink.evaluate(
                (link) => link.innerHTML,
            );
            expect(moreLinkHtml).toContain("<span");
            expect(moreLinkHtml).not.toContain("&lt;");
            const labelDisplay = await moreLink
                .locator(".fc-more-link-label")
                .evaluate((label) => getComputedStyle(label).display);
            // The row is ~35/46/58px at 320/390/479px — all below the 65px
            // threshold, so the label stays hidden here. The visible side of
            // the boundary is pinned in calendar-css-more-link.spec.ts
            expect(labelDisplay, `label at ${width}px`).toBe("none");
            // The visible text must be the clean "+N more" label — an escaped
            // markup regression would surface "<span ...>" characters here
            await expect(moreLink).toHaveText(/^\+\d+ more$/);

            // The "+N more" link must stay inside its day cell (a ~40-44px cell
            // cannot fit the full label, which would bleed over the next cell)
            const dayRect = await day.boundingBox();
            const moreRect = await moreLink.boundingBox();
            expect(
                moreRect.x + moreRect.width,
                `more-link right edge at ${width}px`,
            ).toBeLessThanOrEqual(dayRect.x + dayRect.width + 1);
        }

        const visibleEvent = day.locator(".fc-event:visible").first();
        await visibleEvent.locator(".fc-event-title").click();
        const editDialog = page.getByRole("dialog");
        await expect(editDialog).toBeVisible();
        await editDialog.getByRole("button", { name: "Close modal" }).click();

        await moreLink.click();

        const popover = page.locator("#task-calendar .fc-popover");
        await expect(popover).toBeVisible();
        await expect(page.locator(".fc-priority-badge")).toHaveCount(0);
        const popoverEvents = popover.locator(".fc-daygrid-event");
        expect(await popoverEvents.count()).toBeGreaterThanOrEqual(
            titles.length,
        );
        for (const event of await popoverEvents.all()) {
            // The bottom-sheet popover has enough row width to show both the dot and the ⋮
            await expect(event.locator(".fc-priority-band")).toBeVisible();
            await expect(
                event.locator(".fc-event-actions-trigger"),
            ).toBeVisible();
        }
        for (const title of titles) {
            await expect(popover).toContainText(title);
        }

        const popoverBody = popover.locator(".fc-popover-body");
        const scrollMetrics = await popoverBody.evaluate((element) => ({
            clientHeight: element.clientHeight,
            scrollHeight: element.scrollHeight,
        }));
        expect(scrollMetrics.scrollHeight).toBeGreaterThan(
            scrollMetrics.clientHeight,
        );
        await popoverBody.evaluate((element) => {
            element.scrollTop = element.scrollHeight;
        });
        await expect(
            popover.getByText(longTitle, { exact: true }),
        ).toBeVisible();

        const longTitleLayout = await popover
            .getByText(longTitle, { exact: true })
            .evaluate((element) => {
                const style = getComputedStyle(element);
                return {
                    clientHeight: element.clientHeight,
                    scrollHeight: element.scrollHeight,
                    clientWidth: element.clientWidth,
                    scrollWidth: element.scrollWidth,
                    whiteSpace: style.whiteSpace,
                    textOverflow: style.textOverflow,
                };
            });
        expect(longTitleLayout.scrollHeight).toBeLessThanOrEqual(
            longTitleLayout.clientHeight + 1,
        );
        expect(longTitleLayout.whiteSpace).toBe("nowrap");
        expect(longTitleLayout.textOverflow).toBe("ellipsis");
        expect(longTitleLayout.scrollWidth).toBeGreaterThan(
            longTitleLayout.clientWidth,
        );

        const bounds = await popover.evaluate((element) => {
            const { left, right } = element.getBoundingClientRect();
            return { left, right, viewportWidth: window.innerWidth };
        });
        expect(bounds.left).toBeGreaterThanOrEqual(0);
        expect(bounds.right).toBeLessThanOrEqual(bounds.viewportWidth + 1);
        expect(
            await page.evaluate(
                () => document.documentElement.scrollWidth <= window.innerWidth,
            ),
        ).toBe(true);

        await popover.getByText(longTitle, { exact: true }).tap();
        const taskDialog = page.getByRole("dialog");
        await expect(taskDialog.getByLabel("Title")).toHaveValue(longTitle);
    });

    test("closes the more popover with the close button and outside taps", async ({
        page,
    }) => {
        await page.clock.install({
            time: new Date("2026-10-01T12:00:00-07:00"),
        });
        await signInAndOpenCalendar(page);

        // Sep 28 for the same reason as the scrollable-popover test above:
        // Oct 1 belongs to the timezone specs' drag race
        const titles = [
            "Dense close event one",
            "Dense close event two",
            "Dense close event three",
            "Dense close event four",
        ];

        for (const title of titles) {
            await page.getByRole("button", { name: "Create Task" }).click();
            const dialog = page.getByRole("dialog");
            await dialog.getByLabel("Title").fill(title);
            await dialog.getByLabel("Deadline").fill("2026-09-28T10:00");
            const creation = page.waitForResponse((response) =>
                response.url().includes("/livewire/update"),
            );
            await dialog.getByRole("button", { name: "Create" }).click();
            await creation;
            await expect(dialog).toBeHidden();
        }

        const day = page.locator(
            '#task-calendar .fc-daygrid-day[data-date="2026-09-28"]',
        );
        const moreLink = day.locator(".fc-daygrid-more-link");
        await expect(moreLink).toBeVisible();

        const popover = page.locator("#task-calendar .fc-popover");

        await moreLink.tap();
        await expect(popover).toBeVisible();
        for (const title of titles) {
            await expect(popover).toContainText(title);
        }

        // The ✕ button in the popover header closes it
        await popover.locator(".fc-popover-close").tap();
        await expect(popover).toBeHidden();

        // The popover can be reopened and closed again
        await moreLink.tap();
        await expect(popover).toBeVisible();

        // A tap on the inert date-picker wrapper (outside the popover) closes
        // it — the command bar's padding is too tight to tap safely at 320px
        await page
            .locator("[data-calendar-date-picker]")
            .tap({ position: { x: 2, y: 2 } });
        await expect(popover).toBeHidden();

        // FullCalendar's render pipeline must still work after the popover closed
        await page.locator('[data-calendar-nav="next"]').click();
        await expect(
            page.locator('input[type="text"][placeholder="Select Date.."]'),
        ).toHaveValue("November 2026");
        await expect(
            page.locator("[data-calendar-period]"),
        ).toContainText("November 2026");
    });
});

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

                return {
                    titleCentered:
                        Math.abs(
                            (titleBounds.left + titleBounds.right) / 2 -
                                (controlsBounds.left + controlsBounds.right) /
                                    2,
                        ) <= 1,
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

            if (width >= 768) {
                expect(layout.titleCentered, `title center at ${width}px`).toBe(
                    true,
                );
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
            if (width >= 768) {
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
    await signInAndOpenCalendar(page);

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

    await page.getByRole("button", { name: "Create Task" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Title").fill(taskTitle);
    await dialog.getByLabel("Deadline").fill("2026-10-15T10:00");
    const creation = page.waitForResponse((response) =>
        response.url().includes("/livewire/update"),
    );
    await dialog.getByRole("button", { name: "Create" }).click();
    await creation;
    await expect(dialog).toBeHidden();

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

// A reload reboots the Livewire page ($view resets to the task list), so the
// calendar is re-opened via the Calendar button; Alpine then restores the
// last selected FullCalendar view from localStorage ("calendarView").
test("reopens the last selected calendar view after a reload", async ({
    page,
}) => {
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    await signInAndOpenCalendar(page);

    // Switching to the week view persists the choice
    await page.locator('[data-calendar-view="timeGridWeek"]').click();
    await expect(page.locator(".fc-timegrid")).toBeVisible();
    expect(await localStorageView(page)).toBe("timeGridWeek");

    // After the reload the calendar must come back in the week view
    await reloadAndOpenCalendar(page);
    await expect(page.locator(".fc-timegrid")).toBeVisible();

    // Switching back to month persists that choice the same way
    await page.locator('[data-calendar-view="dayGridMonth"]').click();
    await expect(page.locator(".fc-daygrid")).toBeVisible();
    expect(await localStorageView(page)).toBe("dayGridMonth");

    await reloadAndOpenCalendar(page);
    await expect(page.locator(".fc-daygrid")).toBeVisible();
    await expect(page.locator(".fc-timegrid")).not.toBeVisible();
});

// The compact week chip (16px eventMinHeight) rests on three load-bearing
// knobs: a calendar-wide defaultTimedEventDuration, the week-scoped
// eventShortHeight, and the zeroed chip box CSS. The unit tests only cover
// the option values; the geometry below catches a live rendering regression
// (a 1-hour default renders a ~50px chip with an empty band, lost CSS lets
// the single-row content poke outside the pill).
test("keeps week deadline chips compact and self-contained", async ({
    page,
}) => {
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    await signInAndOpenCalendar(page);

    const taskTitle = "Compact chip task";
    await page.getByRole("button", { name: "Create Task" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Title").fill(taskTitle);
    // Inside the visible scroll window: the view keeps ~90 minutes above
    // the pinned "now" (12:00) when entering the week
    await dialog.getByLabel("Deadline").fill("2026-10-01T13:30");
    const creation = page.waitForResponse((response) =>
        response.url().includes("/livewire/update"),
    );
    await dialog.getByRole("button", { name: "Create" }).click();
    await creation;
    await expect(dialog).toBeHidden();

    await page.locator('[data-calendar-view="timeGridWeek"]').click();
    await expect(page.locator("#task-calendar .fc-timegrid")).toBeVisible();

    const chip = page
        .locator("#task-calendar .fc-timegrid-event")
        .filter({ hasText: taskTitle });
    await expect(chip).toBeVisible();

    const geometry = await chip.evaluate((chipEl) => {
        const chipRect = chipEl.getBoundingClientRect();
        const row = chipEl.querySelector<HTMLElement>(".fc-custom-event");
        const rowRect = row?.getBoundingClientRect();
        const childRects = Array.from(
            row?.querySelectorAll<HTMLElement>(
                ".fc-priority-band, .fc-event-time, .fc-event-title, .fc-event-actions-trigger",
            ) ?? [],
        ).map((child) => child.getBoundingClientRect());
        const within = (rect: DOMRect) =>
            rect.top >= chipRect.top - 0.5 &&
            rect.bottom <= chipRect.bottom + 0.5 &&
            rect.left >= chipRect.left - 0.5 &&
            rect.right <= chipRect.right + 0.5;
        return {
            chipHeight: chipRect.height,
            rowHeight: rowRect ? rowRect.height : 0,
            rowWithinChip: rowRect ? within(rowRect) : false,
            childrenWithinChip:
                childRects.length > 0 && childRects.every(within),
        };
    });

    // eventMinHeight is 22px; allow sub-pixel rounding drift only. The
    // 1-hour default duration produced a ~50px chip with an empty band, and
    // the original 16px chip rendered the single-row content flush to the
    // pill edges (cramped).
    expect(geometry.chipHeight).toBeGreaterThanOrEqual(20);
    expect(geometry.chipHeight).toBeLessThanOrEqual(24);
    // The single-row content must fill the chip box and never poke outside
    // it (the "short" treatment or lost shrink rules once pushed it out)
    expect(geometry.rowHeight).toBeLessThanOrEqual(
        geometry.chipHeight + 0.5,
    );
    expect(geometry.rowWithinChip).toBe(true);
    expect(geometry.childrenWithinChip).toBe(true);

    // At the default 1440px viewport the full-width lane fits the complete
    // "1:30 pm" notation next to the dot, the title, and the trigger — the
    // time is never partially shrunk into "1:3…" fragments (narrower lanes
    // drop the meridiem, then the whole time, via the container queries).
    const notation = await chip.evaluate((chipEl) => {
        const display = (selector: string) => {
            const element = chipEl.querySelector<HTMLElement>(selector);
            return element ? getComputedStyle(element).display : "absent";
        };
        return {
            time: display(".fc-event-time"),
            meridiem: display(".fc-event-time-meridiem"),
        };
    });
    expect(notation.time).toBe("block");
    expect(notation.meridiem).toBe("inline");
});

// Narrow side-by-side lanes (two deadlines five minutes apart) cannot fit
// any time notation next to the dot and the ⋮ trigger, so the whole time is
// dropped while the dot and the title stay visible and inside the chip.
test("drops the week chip time before the title in narrow lanes", async ({
    page,
}) => {
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    await signInAndOpenCalendar(page);

    // 16:00/16:05 stay clear of the seeded 8:30 task and of the 13:30 chip
    // test task above: three deadlines within the collision window would
    // fold into the "+N more" popover (eventMaxStack 2) instead of rendering
    // two side-by-side lanes.
    const tasks = [
        { title: "Narrow lane one", deadline: "2026-10-01T16:00" },
        { title: "Narrow lane two", deadline: "2026-10-01T16:05" },
    ];
    for (const task of tasks) {
        await page.getByRole("button", { name: "Create Task" }).click();
        const dialog = page.getByRole("dialog");
        await dialog.getByLabel("Title").fill(task.title);
        await dialog.getByLabel("Deadline").fill(task.deadline);
        const creation = page.waitForResponse((response) =>
            response.url().includes("/livewire/update"),
        );
        await dialog.getByRole("button", { name: "Create" }).click();
        await creation;
        await expect(dialog).toBeHidden();
    }

    await page.locator('[data-calendar-view="timeGridWeek"]').click();
    await expect(page.locator("#task-calendar .fc-timegrid")).toBeVisible();

    for (const task of tasks) {
        const chip = page
            .locator("#task-calendar .fc-timegrid-event")
            .filter({ hasText: task.title });
        await expect(chip).toBeVisible();

        const geometry = await chip.evaluate((chipEl) => {
            const chipRect = chipEl.getBoundingClientRect();
            const visibleWithin = (selector: string) => {
                const element = chipEl.querySelector<HTMLElement>(selector);
                if (!element) return false;
                if (getComputedStyle(element).display === "none") return false;
                const rect = element.getBoundingClientRect();
                return (
                    rect.width > 0 &&
                    rect.height > 0 &&
                    rect.top >= chipRect.top - 0.5 &&
                    rect.bottom <= chipRect.bottom + 0.5 &&
                    rect.left >= chipRect.left - 0.5 &&
                    rect.right <= chipRect.right + 0.5
                );
            };
            const display = (selector: string) => {
                const element = chipEl.querySelector<HTMLElement>(selector);
                return element ? getComputedStyle(element).display : "absent";
            };
            const titleEl =
                chipEl.querySelector<HTMLElement>(".fc-event-title");
            return {
                dotVisible: visibleWithin(".fc-priority-band"),
                titleVisible: visibleWithin(".fc-event-title"),
                titleWidth: titleEl?.getBoundingClientRect().width ?? 0,
                timeDisplay: display(".fc-event-time"),
                meridiemDisplay: display(".fc-event-time-meridiem"),
            };
        });

        expect(geometry.dotVisible).toBe(true);
        expect(geometry.titleVisible).toBe(true);
        expect(geometry.titleWidth).toBeGreaterThan(8);
        // The ~59px lane fits neither notation next to the dot and trigger
        expect(geometry.timeDisplay).toBe("none");
        expect(geometry.meridiemDisplay).toBe("none");
    }
});

test("keeps week chips visible beside the +N more overlays", async ({
    page,
}) => {
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    await signInAndOpenCalendar(page);

    // Two independent collision clusters on Oct 3 — a day untouched by this
    // spec's fixture (Oct 1) or its earlier tests, so the column holds
    // exactly these two groups. Three deadlines at 11:30
    // and three at 15:30 — deliberately mid-hour, the hard case: eventMaxStack
    // 2 folds one event of each cluster into its own "+N more" badge, and a
    // badge pushed below the chips would spill into the next hour band.
    // Which event gets hidden is not deterministic, so the assertions anchor
    // on the clusters' visible chips, never on a specific title.
    const clusters = [
        { prefix: "Week overlay event", deadline: "2026-10-03T11:30" },
        { prefix: "Stacked cluster", deadline: "2026-10-03T15:30" },
    ];
    for (const cluster of clusters) {
        for (const suffix of ["one", "two", "three"]) {
            await page.getByRole("button", { name: "Create Task" }).click();
            const dialog = page.getByRole("dialog");
            await dialog.getByLabel("Title").fill(`${cluster.prefix} ${suffix}`);
            await dialog.getByLabel("Deadline").fill(cluster.deadline);
            const creation = page.waitForResponse((response) =>
                response.url().includes("/livewire/update"),
            );
            await dialog.getByRole("button", { name: "Create" }).click();
            await creation;
            await expect(dialog).toBeHidden();
        }
    }

    await page.locator('[data-calendar-view="timeGridWeek"]').click();
    await expect(page.locator("#task-calendar .fc-timegrid")).toBeVisible();

    const chipA = page
        .locator("#task-calendar .fc-timegrid-event")
        .filter({ hasText: "Week overlay event" })
        .first();
    const chipB = page
        .locator("#task-calendar .fc-timegrid-event")
        .filter({ hasText: "Stacked cluster" })
        .first();
    await expect(chipA).toBeVisible();
    await expect(chipB).toBeVisible();

    const column = chipA.locator("xpath=ancestor::td[1]");
    const moreLinks = column.locator(".fc-timegrid-more-link");
    await expect(moreLinks).toHaveCount(2);

    // Each badge is a compact overlay pinned to its collision row's right
    // edge, painted over its own cluster's right-hand chip, not a full-width
    // strip: it fits within half the day column, aligns with the chip row of
    // its own collision slot, and stays inside its own hour band even for
    // mid-hour deadlines. The visible chips of each cluster keep their
    // natural side-by-side lanes (roughly half/half) — no chip is narrowed.
    // The two badges stay far apart instead of stacking at the day column's
    // top, which would hide one of them behind the other.
    const geometry = await moreLinks.first().evaluate((badgeEl) => {
        if (!(badgeEl instanceof HTMLElement)) {
            throw new Error("Expected the more-link badge to be an HTML element.");
        }
        const columnEl = badgeEl.closest("td");
        if (!columnEl) {
            throw new Error("Expected the more-link badge to be inside a table cell.");
        }
        // The badge's containing block is `.fc-timegrid-col-events` (the chip
        // lane area), whose right edge is inset from the td by its border —
        // "flush right" means flush with that lane edge (and with the right
        // chip, whose harness also spans the lane)
        const lane = badgeEl.offsetParent?.getBoundingClientRect();
        const laneRight = lane?.right;
        const clusterTop = (title) =>
            Array.from(columnEl.querySelectorAll(".fc-timegrid-event"))
                .find((chip) => chip.textContent.includes(title))
                ?.getBoundingClientRect().top ?? null;
        const topA = clusterTop("Week overlay event");
        const topB = clusterTop("Stacked cluster");
        const overlap = (a, b) =>
            Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
                Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)) >
            0.5;
        const chipsOf = (title) =>
            Array.from(columnEl.querySelectorAll(".fc-timegrid-event"))
                .filter((chip) => chip.textContent.includes(title))
                .map((chip) => chip.getBoundingClientRect());
        const clusterChips = {
            A: chipsOf("Week overlay event"),
            B: chipsOf("Stacked cluster"),
        };
        const badges = Array.from(
            columnEl.querySelectorAll(".fc-timegrid-more-link"),
        )
            .map((badge) => badge.getBoundingClientRect())
            .sort((first, second) => first.top - second.top);
        return {
            badges: badges.map((badgeRect) => {
                // An overlay badge must sit over exactly one chip (its
                // cluster's right-hand lane, at the row's right edge) —
                // never over the left lane or a chip of the other cluster
                const coveredChips = Object.values(clusterChips).map(
                    (rects) =>
                        rects.filter((chipRect) => overlap(badgeRect, chipRect))
                            .length,
                );
                return {
                    top: badgeRect.top,
                    height: badgeRect.height,
                    flushRight: Math.abs(badgeRect.right - laneRight) <= 1,
                    coveredA: coveredChips[0],
                    coveredB: coveredChips[1],
                };
            }),
            topA,
            topB,
            laneA: clusterChips.A.map((rect) => rect.width).sort(
                (first, second) => second - first,
            ),
            laneB: clusterChips.B.map((rect) => rect.width).sort(
                (first, second) => second - first,
            ),
        };
    });

    expect(geometry.topA).not.toBeNull();
    expect(geometry.topB).not.toBeNull();
    expect(geometry.badges).toHaveLength(2);
    // Each badge shares its own cluster's chip row (aligned with the chips,
    // not pushed 24px below them — that would cross the next hour line)
    expect(Math.abs(geometry.badges[0].top - geometry.topA)).toBeLessThanOrEqual(3);
    expect(Math.abs(geometry.badges[1].top - geometry.topB)).toBeLessThanOrEqual(3);
    expect(geometry.badges[1].top - geometry.badges[0].top).toBeGreaterThan(40);
    for (const badge of geometry.badges) {
        expect(badge.height).toBeLessThanOrEqual(24);
        // The badge is pinned to the collision row's right edge
        expect(badge.flushRight).toBe(true);
        // It overlays exactly its cluster's right-hand chip (one covered chip
        // in that cluster) and never spills onto the other cluster's chips
        const [coveredA, coveredB] = [badge.coveredA, badge.coveredB];
        expect(coveredA === 1 || coveredB === 1).toBe(true);
        expect(coveredA + coveredB).toBe(1);
    }
    // The visible chips keep their natural half/half lanes — no chip is
    // narrowed to make room for the overlay badge
    expect(geometry.laneA).toHaveLength(2);
    expect(geometry.laneB).toHaveLength(2);
    for (const lane of [geometry.laneA, geometry.laneB]) {
        expect(Math.abs(lane[0] - lane[1])).toBeLessThanOrEqual(1);
    }

    // Clicking a badge opens a popover listing that cluster's hidden event,
    // and the hidden event stays reachable through it
    await moreLinks.first().click();
    const popover = page.locator("#task-calendar .fc-popover");
    await expect(popover).toBeVisible();
    await expect(popover.locator(".fc-event-title")).toHaveCount(1);
    await popover.locator(".fc-event-title").first().click();
    const detailDialog = page.getByRole("dialog");
    await expect(detailDialog).toBeVisible();
    await detailDialog.getByRole("button", { name: "Close modal" }).click();

    // Close the popover by tapping the inert date-picker wrapper (outside
    // the popover, no click handler of its own)
    await page
        .locator("[data-calendar-date-picker]")
        .click({ position: { x: 2, y: 2 } });
    await expect(popover).toBeHidden();

    // A visible chip is still clickable (not blocked by the overlay badges)
    await chipA.locator(".fc-event-title").click();
    const chipDialog = page.getByRole("dialog");
    await expect(chipDialog).toBeVisible();
    await chipDialog.getByRole("button", { name: "Close modal" }).click();
});

test("keeps the +N more badge usable in narrow week columns", async ({
    page,
}) => {
    await page.setViewportSize({ width: 768, height: 1000 });
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    await signInAndOpenCalendar(page);

    // Sep 30 — a day of the displayed week untouched by this spec's fixture
    // (Oct 1) or its earlier tests, so nothing else adds chips or badges to
    // this column. Three mid-hour deadlines (11:30):
    // eventMaxStack 2 folds one event into a "+1 more" badge. At this width a
    // day column is ~85px, so the badge overlays the right-hand chip's right
    // edge while the two visible chips keep their natural ~half/half lanes;
    // the badge must stay off the chips' priority dots and the chips must
    // stay clickable and expose their full titles through the hover tooltip.
    const prefix = "Narrow badge event";
    for (const suffix of ["one", "two", "three"]) {
        await page.getByRole("button", { name: "Create Task" }).click();
        const dialog = page.getByRole("dialog");
        await dialog.getByLabel("Title").fill(`${prefix} ${suffix}`);
        await dialog.getByLabel("Deadline").fill("2026-09-30T11:30");
        const creation = page.waitForResponse((response) =>
            response.url().includes("/livewire/update"),
        );
        await dialog.getByRole("button", { name: "Create" }).click();
        await creation;
        await expect(dialog).toBeHidden();
    }

    await page.locator('[data-calendar-view="timeGridWeek"]').click();
    await expect(page.locator("#task-calendar .fc-timegrid")).toBeVisible();

    const clusterChip = page
        .locator("#task-calendar .fc-timegrid-event")
        .filter({ hasText: prefix })
        .first();
    await expect(clusterChip).toBeVisible();

    const column = clusterChip.locator("xpath=ancestor::td[1]");
    const moreLinks = column.locator(".fc-timegrid-more-link");
    await expect(moreLinks).toHaveCount(1);

    const badge = moreLinks.first();
    const clusterChips = page
        .locator("#task-calendar .fc-timegrid-event")
        .filter({ hasText: prefix });
    await expect(clusterChips).toHaveCount(2);

    const geometry = await badge.evaluate((badgeEl) => {
        if (!(badgeEl instanceof HTMLElement)) {
            throw new Error("Expected the more-link badge to be an HTML element.");
        }
        const columnEl = badgeEl.closest("td");
        if (!columnEl) {
            throw new Error("Expected the more-link badge to be inside a table cell.");
        }
        const badgeRect = badgeEl.getBoundingClientRect();
        // The badge's containing block is `.fc-timegrid-col-events` (the chip
        // lane area), whose right edge is inset from the td by its border —
        // "flush right" means flush with that lane edge (and with the right
        // chip, whose harness also spans the lane)
        const lane = badgeEl.offsetParent?.getBoundingClientRect();
        const laneRight = lane?.right;
        const laneWidth = lane?.width;
        const chipRects = Array.from(
            columnEl.querySelectorAll(".fc-timegrid-event"),
        ).map((chipEl) => chipEl.getBoundingClientRect());
        const overlap = (a, b) =>
            Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
                Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)) >
            0.5;
        return {
            badgeTop: badgeRect.top,
            badgeHeight: badgeRect.height,
            badgeWidth: badgeRect.width,
            badgeRight: badgeRect.right,
            laneRight: laneRight,
            laneWidth: laneWidth,
            columnWidth: columnEl.getBoundingClientRect().width,
            chipTop: Math.min(...chipRects.map((rect) => rect.top)),
            chipWidths: chipRects.map((rect) => rect.width),
            coveredChipCount: chipRects.filter((rect) =>
                overlap(badgeRect, rect),
            ).length,
            dotCoveredByBadge: Array.from(
                columnEl.querySelectorAll(
                    ".fc-timegrid-event .fc-priority-band",
                ),
            ).some((dotEl) => overlap(dotEl.getBoundingClientRect(), badgeRect)),
        };
    });

    // The badge shares its cluster's chip row and stays inside the hour band,
    // pinned to the row's right edge
    expect(Math.abs(geometry.badgeTop - geometry.chipTop)).toBeLessThanOrEqual(3);
    expect(geometry.badgeHeight).toBeLessThanOrEqual(24);
    expect(Math.abs(geometry.badgeRight - geometry.laneRight)).toBeLessThanOrEqual(1);
    expect(geometry.badgeWidth / geometry.columnWidth).toBeLessThanOrEqual(0.5);

    // Overlay design: the two visible chips keep their natural half/half
    // lanes and the badge paints over one of them (its cluster's right-hand
    // chip) — never over both, and never over either chip's priority dot
    for (const chipWidth of geometry.chipWidths) {
        expect(chipWidth).toBeGreaterThanOrEqual(geometry.laneWidth / 2 - 1);
    }
    expect(geometry.coveredChipCount).toBe(1);
    expect(geometry.dotCoveredByBadge).toBe(false);

    // The badge still opens the popover listing the cluster's hidden event
    await badge.click();
    const popover = page.locator("#task-calendar .fc-popover");
    await expect(popover).toBeVisible();
    await expect(popover.locator(".fc-event-title")).toHaveCount(1);
    await popover.locator(".fc-event-title").first().click();
    const detailDialog = page.getByRole("dialog");
    await expect(detailDialog).toBeVisible();
    await detailDialog.getByRole("button", { name: "Close modal" }).click();

    // Close the popover by tapping the inert date-picker wrapper (outside
    // the popover, no click handler of its own)
    await page
        .locator("[data-calendar-date-picker]")
        .click({ position: { x: 2, y: 2 } });
    await expect(popover).toBeHidden();

    // Both chips stay clickable: the left lane is untouched, and the right
    // lane keeps a free strip to the left of the overlaid badge
    const leftBBox = await clusterChips.nth(0).boundingBox();
    const rightBBox = await clusterChips.nth(1).boundingBox();
    const indexes =
        (leftBBox?.x ?? 0) <= (rightBBox?.x ?? 0) ? [0, 1] : [1, 0];

    await clusterChips.nth(indexes[0]).locator(".fc-event-title").click();
    const chipDialog = page.getByRole("dialog");
    await expect(chipDialog).toBeVisible();
    await chipDialog.getByRole("button", { name: "Close modal" }).click();

    await clusterChips
        .nth(indexes[1])
        .click({ position: { x: 8, y: 11 } });
    const rightDialog = page.getByRole("dialog");
    await expect(rightDialog).toBeVisible();
    await rightDialog.getByRole("button", { name: "Close modal" }).click();

    // The chip partially covered by the badge still exposes its full title
    // through the hover tooltip (hover on the uncovered left strip)
    const rightChipTitle =
        (await clusterChips.nth(indexes[1]).locator(".fc-event-title").textContent())?.trim() ??
        "";
    await clusterChips
        .nth(indexes[1])
        .hover({ position: { x: 8, y: 11 } });
    const tooltip = page.locator(".tippy-box");
    await expect(tooltip).toBeVisible();
    await expect(tooltip.locator("strong")).toHaveText(rightChipTitle);
});

// Chips near 24:00 (from about 23:34 on at the default slot height) start
// within eventMinHeight of the day's bottom edge and would be clipped by the
// scroller's overflow: the 23:59 chip used to render (nearly) nothing. The
// day-end clamp pulls them up so the whole chip stays visible.
test("keeps late-night week chips fully visible at the day boundary", async ({
    page,
}) => {
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    await signInAndOpenCalendar(page);

    // Sep 29 — a day of the displayed week untouched by this spec's fixture
    // (Oct 1) or its earlier tests, so nothing else adds chips to this
    // column. Two deadlines within
    // ~26 grid minutes render as side-by-side lanes, and both overflow the
    // day boundary.
    const tasks = [
        { title: "Late night one", deadline: "2026-09-29T23:45" },
        { title: "Late night two", deadline: "2026-09-29T23:59" },
    ];
    for (const task of tasks) {
        await page.getByRole("button", { name: "Create Task" }).click();
        const dialog = page.getByRole("dialog");
        await dialog.getByLabel("Title").fill(task.title);
        await dialog.getByLabel("Deadline").fill(task.deadline);
        const creation = page.waitForResponse((response) =>
            response.url().includes("/livewire/update"),
        );
        await dialog.getByRole("button", { name: "Create" }).click();
        await creation;
        await expect(dialog).toBeHidden();
    }

    await page.locator('[data-calendar-view="timeGridWeek"]').click();
    await expect(page.locator("#task-calendar .fc-timegrid")).toBeVisible();

    // Wait for both chips to finish rendering before reading geometry: the
    // week switch triggers datesSet → loadEvents, and measuring during that
    // Livewire roundtrip could evaluate an empty (or half-populated) chip
    // list under parallel load.
    const chips = page
        .locator("#task-calendar .fc-timegrid-event")
        .filter({ hasText: "Late night" });
    await expect(chips).toHaveCount(2);

    const geometry = await chips.evaluateAll((chipElements) =>
        chipElements.map((chipElement) => {
            const chipRect = chipElement.getBoundingClientRect();
            const frameRect = chipElement
                .closest(".fc-timegrid-col-frame")
                ?.getBoundingClientRect();
            return {
                title: chipElement.querySelector(".fc-event-title")
                    ?.textContent,
                top: chipRect.top,
                bottom: chipRect.bottom,
                height: chipRect.height,
                left: chipRect.left,
                frameTop: frameRect?.top,
                frameBottom: frameRect?.bottom,
            };
        }),
    );

    expect(geometry).toHaveLength(2);
    for (const chip of geometry) {
        // The chip is one of the last two lanes, so tell the two apart by
        // x position rather than by a deterministic title ordering
        expect(chip.height).toBeGreaterThanOrEqual(20);
        // Clamped: the chip's bottom edge never passes the day boundary
        // even for the 23:59 (fully inside the clip zone before the clamp)
        expect(
            chip.bottom,
            `chip "${chip.title}" bottom vs day boundary`,
        ).toBeLessThanOrEqual(chip.frameBottom + 1);
        expect(
            chip.top,
            `chip "${chip.title}" top vs day start`,
        ).toBeGreaterThanOrEqual(chip.frameTop - 1);
    }

    // The two chips stay side-by-side lanes (not crushed onto each other)
    const sortedLeft = geometry.map((chip) => chip.left).sort((a, b) => a - b);
    expect(sortedLeft[1] - sortedLeft[0]).toBeGreaterThan(1);

    // A late-night chip is still clickable — the clamp shift must not break
    // its hit target
    const lateChip = page
        .locator("#task-calendar .fc-timegrid-event")
        .filter({ hasText: "Late night two" });
    await expect(lateChip).toHaveCount(1);
    await lateChip.locator(".fc-event-title").click();
    const chipDialog = page.getByRole("dialog");
    await expect(chipDialog).toBeVisible();
    await chipDialog.getByRole("button", { name: "Close modal" }).click();
});

async function localStorageView(page: Page) {
    return page.evaluate(() => localStorage.getItem("calendarView"));
}

async function reloadAndOpenCalendar(page: Page) {
    await page.reload();
    await page.getByRole("button", { name: "Calendar", exact: true }).click();
}
