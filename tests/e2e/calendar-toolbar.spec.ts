import { expect, test } from "@playwright/test";
import { reloadAndOpenCalendar, signInAndOpenCalendar } from "./support/calendar";
import { seedAndOpenCalendar } from "./support/seed";

test("keeps calendar controls usable across viewport widths", async ({
    page,
}) => {
    await signInAndOpenCalendar(page);

    const calendar = page.locator("#task-calendar .fc-daygrid");

    const minimumDayCellWidths = new Map([
        [320, 40],
        [390, 49],
        [639, 74],
        [640, 75],
        [768, 90],
        [1024, 95],
        [1280, 125],
        [1279, 125],
        [1440, 125],
    ]);
    const viewportHeights = new Map([
        [320, 900],
        [390, 900],
        [639, 800],
        [640, 800],
        [768, 900],
        [1024, 768],
        [1279, 800],
        [1280, 720],
        [1440, 900],
    ]);

    for (const width of minimumDayCellWidths.keys()) {
        await page.setViewportSize({
            width,
            height: viewportHeights.get(width),
        });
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
                window.innerWidth <= 639
                    ? controls.querySelector('[data-calendar-nav-mobile="today"]')
                    : controls.querySelector('[data-calendar-nav="today"]'),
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
            const navBounds = bounds(
                controls.querySelector('[data-calendar-nav="prev"]')
                    .parentElement,
            );
            const pickerBounds = bounds(
                controls.querySelector("[data-calendar-date-picker]"),
            );
            const todayBounds = bounds(leftControls[2]);
            const viewLabelBounds = bounds(
                controls.querySelector("[data-calendar-mobile-view-label]"),
            );
            const viewToggleBounds = bounds(
                controls.querySelector('[data-calendar-view="dayGridMonth"]')
                    .parentElement,
            );
            const filterBar = document.querySelector(
                "[data-calendar-filter-bar]",
            );
            const filterBarStyle = getComputedStyle(filterBar);
            // Compare vertical centers, not tops: siblings on the same flex
            // row are center-aligned, so controls of different heights have
            // different tops even though they share one row.
            const visibleRows = (elements) =>
                new Set(
                    elements
                        .filter(
                            (element) => element.getClientRects().length > 0,
                        )
                        .map((element) => {
                            const box = element.getBoundingClientRect();
                            return Math.round(box.top + box.height / 2);
                        }),
                ).size;
            const legendRoot = filterBar.lastElementChild?.firstElementChild;
            const monthView = document.querySelector(
                "#task-calendar .fc-dayGridMonth-view",
            );
            const dateNumber = monthView?.querySelector(
                ".fc-daygrid-day-number",
            );
            const dateCell = dateNumber?.closest(".fc-daygrid-day");
            const dateBounds = dateNumber?.getBoundingClientRect();
            const dateCellBounds = dateCell?.getBoundingClientRect();
            const filterButton = controls.querySelector(
                "[data-calendar-filter-toggle]",
            );
            // The middle grid column's bounds (≤ 639px the bar is a
            // 5-column grid with a 1fr spacer before the Month badge; the
            // title occupies the second column, whose edges are the
            // symmetric reference)
            const controlStyle = getComputedStyle(controls);
            const middleColumnBounds = (() => {
                const tracks = controlStyle.gridTemplateColumns
                    .split(" ")
                    .map(Number.parseFloat);
                if (tracks.length < 2) {
                    return null;
                }
                const left =
                    controlsBounds.left +
                    controls.clientLeft +
                    Number.parseFloat(controlStyle.paddingLeft) +
                    tracks[0] +
                    Number.parseFloat(controlStyle.columnGap);
                const width = tracks[1];
                return { left, right: left + width };
            })();

            // The title mirrors calendar.view.title; below md the nav group
            // and the picker (and the toggle and the filter) stack in
            // separate grid rows sharing the same left edge, so ordering is
            // asserted only between controls of the same visual row
            const orderWithinRowsPreserved = (elements) =>
                elements
                    .filter((element) => element.getClientRects().length > 0)
                    .every((element, index, visibleElements) => {
                        if (index === 0) {
                            return true;
                        }
                        const first = bounds(visibleElements[index - 1]);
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
                // Per-control rows: ≤ 639px the nav wrapper dissolves with
                // display:contents so its buttons carry their own grid slots
                prevGridRow: gridRow(leftControls[0]),
                nextGridRow: gridRow(leftControls[1]),
                todayGridRow:
                    window.innerWidth <= 639
                        ? gridRow(leftControls[2].parentElement)
                        : gridRow(leftControls[2]),
                navGridRow: gridRow(leftControls[0].parentElement),
                toggleGridRow: gridRow(rightControls[0].parentElement),
                toggleDisplay: getComputedStyle(
                    rightControls[0].parentElement,
                ).display,
                pickerGridRow:
                    window.innerWidth <= 639
                        ? gridRow(leftControls[3].parentElement)
                        : gridRow(leftControls[3]),
                filterGridRow:
                    window.innerWidth <= 639
                        ? gridRow(rightControls[2].parentElement.parentElement)
                        : gridRow(rightControls[2].parentElement),
                filterLabelDisplay: getComputedStyle(
                    filterButton.querySelector("[data-calendar-filter-label]"),
                ).display,
                viewLabelDisplay: getComputedStyle(
                    controls.querySelector("[data-calendar-mobile-view-label]"),
                ).display,
                viewLabelGridRow: gridRow(
                    controls.querySelector("[data-calendar-mobile-view-label]"),
                ),
                mobileLeftGroupInset:
                    bounds(leftControls[0]).left - controlsBounds.left,
                mobileGapBeforeTitle:
                    titleBounds.left - bounds(leftControls[0]).right,
                mobileGapAfterTitle:
                    bounds(leftControls[1]).left - titleBounds.right,
                mobileBadgeRightInset:
                    controlsBounds.right - viewLabelBounds.right,
                mobilePickerWidth: pickerBounds.right - pickerBounds.left,
                mobilePickerFollowsToday:
                    pickerBounds.left >= todayBounds.right - 1,
                leftPositions: [
                    ...leftControls,
                    ...rightControls,
                ].map((element) => bounds(element).left),
                leftOrderIsPreserved: orderWithinRowsPreserved(leftControls),
                rightOrderIsPreserved:
                    orderWithinRowsPreserved(rightControls),
                titleBounds,
                prevBounds: bounds(leftControls[0]),
                nextBounds: bounds(leftControls[1]),
                titleCentered:
                    Math.abs(
                        (titleBounds.left + titleBounds.right) / 2 -
                            (controlsBounds.left + controlsBounds.right) / 2,
                    ) <= 1,
                monthTitleFollowsNavigation:
                    titleBounds.left >= navBounds.right - 1 &&
                    titleBounds.right <= pickerBounds.left + 1,
                monthControlsAreRightAligned:
                    pickerBounds.left >= titleBounds.right - 1 &&
                    viewToggleBounds.left >= pickerBounds.right - 1,
                filterBarHasOwnSurface:
                    Number.parseFloat(filterBarStyle.borderTopWidth) === 1 &&
                    filterBarStyle.backgroundColor !== "rgba(0, 0, 0, 0)" &&
                    Number.parseFloat(filterBarStyle.borderTopLeftRadius) > 0,
                // Filters and legend share one row from 640px. The legend
                // itself keeps Priority and Status side by side.
                filterBarRows: visibleRows([...filterBar.children]),
                legendRows: legendRoot
                    ? visibleRows([...legendRoot.children])
                    : 0,
                toolbarOverflows:
                    controls.scrollWidth > controls.clientWidth + 1,
                filterBarOverflows:
                    filterBar.scrollWidth > filterBar.clientWidth + 1,
                oneRowOrderIsPreserved: (() => {
                    const rowElements = [
                        leftControls[0].parentElement,
                        title,
                        leftControls[3],
                        rightControls[0].parentElement,
                    ];
                    return (
                        rowElements.every(
                            (element) => element.getClientRects().length > 0,
                        ) &&
                        rowElements.every(
                            (element, index) =>
                                index === 0 ||
                                bounds(rowElements[index - 1]).right <=
                                    bounds(element).left + 1,
                        )
                    );
                })(),
                monthDateRowIsRightAligned: Boolean(
                    dateNumber &&
                        getComputedStyle(
                            dateNumber.closest(".fc-daygrid-day-top"),
                        ).flexDirection === "row-reverse",
                ),
                monthWeekdaysAreUppercase:
                    monthView !== null &&
                    getComputedStyle(
                        monthView.querySelector(".fc-col-header-cell-cushion"),
                    ).textTransform === "uppercase",
                monthGridBorderColor: monthView
                    ? getComputedStyle(monthView)
                        .getPropertyValue("--fc-border-color")
                        .trim()
                    : null,
                calendarGridBorder: getComputedStyle(
                    document.querySelector("#task-calendar"),
                )
                    .getPropertyValue("--cal-grid-border")
                    .trim(),
                monthDateIsOnRight:
                    dateBounds !== undefined &&
                    dateCellBounds !== undefined &&
                    dateBounds.left - dateCellBounds.left >
                        dateCellBounds.width / 2,
                monthDateRightInset:
                    dateBounds !== undefined && dateCellBounds !== undefined
                        ? dateCellBounds.right - dateBounds.right
                        : Number.POSITIVE_INFINITY,
                titleCenteredBetweenFlanks:
                    middleColumnBounds !== null &&
                    Math.abs(
                        (titleBounds.left + titleBounds.right) / 2 -
                            (middleColumnBounds.left +
                                middleColumnBounds.right) /
                                2,
                    ) <= 1,
                titleFlanked:
                    titleBounds.left >= bounds(leftControls[0]).right - 1 &&
                    titleBounds.right <= bounds(leftControls[1]).left + 1,
                gridColumnCount: getComputedStyle(controls)
                    .gridTemplateColumns.split(" ").length,
                controlHeights: [
                    bounds(leftControls[0]).height,
                    bounds(leftControls[2]).height,
                    bounds(leftControls[3]).height,
                    bounds(rightControls[2]).height,
                ].filter((height, index) => [
                    leftControls[0],
                    leftControls[2],
                    leftControls[3],
                    rightControls[2],
                ][index].getClientRects().length > 0),
                actionFontSizes: [
                    '[data-calendar-nav="today"]',
                    "[data-calendar-toolbar-date]",
                    '[data-calendar-view="dayGridMonth"]',
                    "[data-calendar-filter-toggle]",
                ]
                    .map((selector) => controls.querySelector(selector))
                    .filter((element) => element.getClientRects().length > 0)
                    .map((element) => getComputedStyle(element).fontSize),
                periodFontSize: fontSize("[data-calendar-period]"),
            };
        });

        expect(toolbar.leftOrderIsPreserved).toBe(true);
        expect(toolbar.rightOrderIsPreserved).toBe(true);
        expect(toolbar.titleGridRow).toBe("1");
        // Month weekdays are uppercase short labels at every width.
        expect(toolbar.monthWeekdaysAreUppercase).toBe(true);
        // The title centers on the full bar only when it spans all five
        // columns in the existing tablet/week layouts; desktop month mode
        // places it between navigation and the right-aligned controls.
        if (width >= 640) {
            // The month grid itself is identical from tablet up:
            // upper-right date numbers, natural event flow, and themed
            // grid lines. Only the command surface differs.
            expect(toolbar.monthDateRowIsRightAligned).toBe(true);
            expect(toolbar.monthDateIsOnRight).toBe(true);
            expect(toolbar.monthDateRightInset).toBeLessThanOrEqual(16);
            expect(toolbar.monthGridBorderColor).toBe(
                toolbar.calendarGridBorder,
            );
            expect(toolbar.monthGridBorderColor).not.toBe("");
        }
        if (width >= 1024) {
            expect(toolbar.gridColumnCount).toBe(4);
            expect(toolbar.viewLabelDisplay).toBe("none");
            expect(toolbar.monthTitleFollowsNavigation).toBe(true);
            expect(toolbar.monthControlsAreRightAligned).toBe(true);
            expect(toolbar.filterBarHasOwnSurface).toBe(true);
        } else if (width >= 640) {
            expect(toolbar.gridColumnCount).toBe(5);
            expect(toolbar.viewLabelDisplay).toBe("none");
        }
        if (width >= 1024) {
            expect(toolbar.navGridRow).toBe("1");
            expect(toolbar.toggleGridRow).toBe("1");
            expect(toolbar.pickerGridRow).toBe("1");
            expect(Math.max(...toolbar.controlHeights)).toBeLessThanOrEqual(
                Math.min(...toolbar.controlHeights) + 1,
            );
            expect(new Set(toolbar.actionFontSizes).size).toBe(1);
            expect(
                toolbar.actionFontSizes.every(
                    (fontSize) => parseFloat(fontSize) >= 12,
                ),
            ).toBe(true);
            expect(parseFloat(toolbar.periodFontSize)).toBeGreaterThanOrEqual(
                18,
            );
            expect(
                page.locator("[data-calendar-filter-bar]"),
            ).toBeVisible();
            expect(
                page.locator("[data-calendar-filter-toggle]"),
            ).toBeHidden();
            expect(toolbar.filterBarRows, `filter rows at ${width}px`).toBe(1);
            expect(toolbar.legendRows, `legend rows at ${width}px`).toBe(1);
        } else if (width >= 640) {
            // Tablets keep the reference one-row command bar followed by a
            // single row of filters and legend.
            expect(toolbar.navGridRow).toBe("1");
            expect(toolbar.toggleGridRow).toBe("1");
            expect(toolbar.pickerGridRow).toBe("1");
            expect(
                toolbar.oneRowOrderIsPreserved,
                `toolbar order at ${width}px`,
            ).toBe(true);
            expect(toolbar.monthTitleFollowsNavigation).toBe(true);
            expect(toolbar.monthControlsAreRightAligned).toBe(true);
            expect(toolbar.toolbarOverflows, `toolbar overflow at ${width}px`).toBe(
                false,
            );
            expect(
                toolbar.filterBarOverflows,
                `filter bar overflow at ${width}px`,
            ).toBe(false);
            expect(
                page.locator("[data-calendar-filter-bar]"),
            ).toBeVisible();
            expect(
                page.locator("[data-calendar-filter-toggle]"),
            ).toBeHidden();
            expect(toolbar.filterBarRows, `filter rows at ${width}px`).toBe(1);
            expect(toolbar.legendRows, `legend rows at ${width}px`).toBe(1);
            expect(new Set(toolbar.actionFontSizes).size).toBe(1);
            expect(parseFloat(toolbar.periodFontSize)).toBeGreaterThan(
                parseFloat(toolbar.actionFontSizes[0]),
            );
            if (width >= 768) {
                expect(Math.max(...toolbar.controlHeights)).toBeLessThanOrEqual(
                    Math.min(...toolbar.controlHeights) + 1,
                );
            }
        } else if (width <= 639) {
            // Mobile two-row bar: the nav wrapper dissolves with
            // display:contents, so its buttons own their grid slots and the
            // wrapper itself carries no meaningful row. The static Month
            // badge occupies the fourth column on row 1.
            expect(toolbar.gridColumnCount).toBe(5);
            expect(toolbar.viewLabelDisplay).toBe("block");
            expect(toolbar.viewLabelGridRow).toBe("1");
            expect(toolbar.prevGridRow).toBe("1");
            expect(toolbar.nextGridRow).toBe("1");
            expect(toolbar.todayGridRow).toBe("2");
            expect(toolbar.toggleGridRow).toBe("2");
            // The Month/Week toggle is hidden (mobile is always month view)
            expect(toolbar.toggleDisplay).toBe("none");
            expect(toolbar.pickerGridRow).toBe("2");
            expect(toolbar.filterGridRow).toBe("2");
            expect(
                page.locator("[data-calendar-filter-bar]"),
            ).toBeHidden();
            expect(
                page.locator("[data-calendar-filter-toggle]"),
            ).toBeVisible();
            // Mobile keeps the Filter label beside its funnel icon. As a
            // flex item its computed display is blockified to "block".
            expect(toolbar.filterLabelDisplay).toBe("block");
            await expect(
                page.locator("[data-calendar-filter-label]"),
            ).toBeVisible();
            // Row 1: prev / title / next stay anchored left with equal gaps,
            // while the Month badge is pushed to the right edge.
            expect(toolbar.titleFlanked).toBe(true);
            expect(toolbar.titleCenteredBetweenFlanks).toBe(true);
            expect(toolbar.mobileLeftGroupInset).toBeLessThanOrEqual(12);
            expect(
                Math.abs(
                    toolbar.mobileGapBeforeTitle - toolbar.mobileGapAfterTitle,
                ),
            ).toBeLessThanOrEqual(1);
            expect(toolbar.mobileBadgeRightInset).toBeLessThanOrEqual(12);
            // Row 2: the picker stays text-sized and starts beside Today.
            expect(toolbar.mobilePickerWidth).toBeLessThanOrEqual(150);
            expect(toolbar.mobilePickerFollowsToday).toBe(true);
        }
    }
});

test("keeps the centered desktop toolbar layout in week view", async ({
    page,
}) => {
    await signInAndOpenCalendar(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator('[data-calendar-view="timeGridWeek"]').click();
    await expect(
        page.locator("#task-calendar .fc-timeGridWeek-view"),
    ).toBeVisible();

    const toolbar = await page.locator("#calendar-controls").evaluate((controls) => {
        const title = controls.querySelector("[data-calendar-period]");
        const controlsBounds = controls.getBoundingClientRect();
        const titleBounds = title.getBoundingClientRect();

        return {
            gridColumnCount: getComputedStyle(controls)
                .gridTemplateColumns.split(" ").length,
            titleCentered:
                Math.abs(
                    (titleBounds.left + titleBounds.right) / 2 -
                        (controlsBounds.left + controlsBounds.right) / 2,
                ) <= 1,
        };
    });

    expect(toolbar.gridColumnCount).toBe(5);
    expect(toolbar.titleCentered).toBe(true);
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
test("restores the calendar view and period from the URL after a reload", async ({
    page,
}) => {
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    await signInAndOpenCalendar(page);

    const historyLength = await page.evaluate(() => history.length);

    // Switching to the week view writes `view`; the week contains today, so
    // `date` stays omitted.
    await page.locator('[data-calendar-view="timeGridWeek"]').click();
    await expect(page.locator(".fc-timegrid")).toBeVisible();
    await expect(page).toHaveURL(/\/calendar\?view=week$/);

    // Navigating to another week writes the Sunday as `date`.
    await page.locator('[data-calendar-nav="next"]').click();
    await expect(page).toHaveURL(/\/calendar\?view=week&date=2026-10-04$/);

    await reloadAndOpenCalendar(page);
    await expect(page.locator(".fc-timegrid")).toBeVisible();
    await expect(page).toHaveURL(/\/calendar\?view=week&date=2026-10-04$/);

    // Back to the month view: October contains today, so both parameters are
    // dropped.
    await page.locator('[data-calendar-view="dayGridMonth"]').click();
    await expect(page.locator(".fc-daygrid")).toBeVisible();
    await expect(page).toHaveURL(/\/calendar$/);

    // A month without today writes its first day as `date`.
    await page.locator('[data-calendar-nav="next"]').click();
    await expect(page).toHaveURL(/\/calendar\?date=2026-11-01$/);

    await reloadAndOpenCalendar(page);
    await expect(page.locator(".fc-daygrid")).toBeVisible();
    await expect(page).toHaveURL(/\/calendar\?date=2026-11-01$/);

    // Calendar state changes replace the current history entry.
    expect(await page.evaluate(() => history.length)).toBe(historyLength);
});

test("ignores invalid calendar URL values", async ({ page }) => {
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    await signInAndOpenCalendar(page);

    await page.goto("/calendar?view=list&date=tomorrow");
    await expect(page.locator(".fc-daygrid")).toBeVisible();
    await expect(page).toHaveURL(/\/calendar$/);

    await page.goto("/calendar?view=week&date=not-a-date");
    await expect(page.locator(".fc-timegrid")).toBeVisible();
    await expect(page).toHaveURL(/\/calendar\?view=week$/);
});
