import { expect, test, type Page } from "@playwright/test";
import { signInAndOpenCalendar } from "./support/calendar";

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

async function expectViewportLayouts(
    page: Page,
    widths: readonly number[],
): Promise<void> {
    const calendar = page.locator("#task-calendar .fc-daygrid");

    for (const width of widths) {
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
            await expect(
                page.locator("[data-calendar-filter-bar]"),
            ).toBeVisible();
            await expect(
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
            await expect(
                page.locator("[data-calendar-filter-bar]"),
            ).toBeVisible();
            await expect(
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
            await expect(
                page.locator("[data-calendar-filter-bar]"),
            ).toBeHidden();
            await expect(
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
}

test("keeps calendar controls usable at mobile widths", async ({ page }) => {
    test.setTimeout(60_000);
    await signInAndOpenCalendar(page);
    await expectViewportLayouts(page, [320, 390, 639]);
});

test("keeps calendar controls usable at tablet widths", async ({ page }) => {
    test.setTimeout(60_000);
    await signInAndOpenCalendar(page);
    await expectViewportLayouts(page, [640, 768, 1024]);
});

test("keeps calendar controls usable at desktop widths", async ({ page }) => {
    test.setTimeout(60_000);
    await signInAndOpenCalendar(page);
    await expectViewportLayouts(page, [1280, 1279, 1440]);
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
