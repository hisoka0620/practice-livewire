import { expect, test } from "@playwright/test";
import { seedAndOpenCalendar } from "./support/seed";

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
    // Inside the visible scroll window: the view keeps ~90 minutes above
    // the pinned "now" (12:00) when entering the week.
    await seedAndOpenCalendar(page, [
        {
            title: "Compact chip task",
            deadline: "2026-10-01T13:30:00-07:00",
        },
    ]);

    await page.locator('[data-calendar-view="timeGridWeek"]').click();
    await expect(page.locator("#task-calendar .fc-timegrid")).toBeVisible();

    const chip = page
        .locator("#task-calendar .fc-timegrid-event")
        .filter({ hasText: "Compact chip task" });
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
    await seedAndOpenCalendar(page, [
        { title: "Narrow lane one", deadline: "2026-10-01T16:00:00-07:00" },
        { title: "Narrow lane two", deadline: "2026-10-01T16:05:00-07:00" },
    ]);

    await page.locator('[data-calendar-view="timeGridWeek"]').click();
    await expect(page.locator("#task-calendar .fc-timegrid")).toBeVisible();

    const tasks = [
        { title: "Narrow lane one" },
        { title: "Narrow lane two" },
    ];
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

// Chips near 24:00 (from about 23:34 on at the default slot height) start
// within eventMinHeight of the day's bottom edge and would be clipped by the
// scroller's overflow: the 23:59 chip used to render (nearly) nothing. The
// day-end clamp pulls them up so the whole chip stays visible.

test("keeps mobile event titles on one line and preserves the full edit value", async ({
    page,
}) => {
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    const title =
        "A deliberately long mobile calendar title that should be truncated to one visible line";
    await seedAndOpenCalendar(page, [
        { title, deadline: "2026-10-20T10:00:00-07:00" },
    ]);
    await page.setViewportSize({ width: 390, height: 844 });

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
    const shortTitle = "Planning";
    const longTitle =
        "A long calendar title for intermediate widths that should truncate without covering event controls";
    await seedAndOpenCalendar(page, [
        { title: shortTitle, deadline: "2026-10-20T10:00:00-07:00" },
        { title: longTitle, deadline: "2026-10-20T10:00:00-07:00" },
    ]);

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
    // Hover-activated opacity can race a FullCalendar morph right after the
    // viewport resize; retry the hover until the trigger reaches full
    // opacity instead of assuming the first hover lands on the live element.
    await expect(async () => {
        await longEvent.hover();
        await expect(
            longEvent.locator(".fc-event-actions-trigger"),
        ).toHaveCSS("opacity", "1");
    }).toPass();

    await page.setViewportSize({ width: 1280, height: 900 });
    await expect(longEvent.locator(".fc-event-time")).not.toHaveCSS(
        "display",
        "none",
    );
    await longEvent.hover();
    await expect(longEvent.locator(".fc-event-time")).toBeVisible();
    await expect(longEvent.locator(".fc-event-title")).toHaveText(longTitle);
    await expect(async () => {
        await longEvent.hover();
        await expect(
            longEvent.locator(".fc-event-actions-trigger"),
        ).toHaveCSS("opacity", "1");
    }).toPass();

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
    // Two deadlines within ~26 grid minutes render as side-by-side lanes,
    // and both overflow the day boundary.
    await seedAndOpenCalendar(page, [
        { title: "Late night one", deadline: "2026-09-29T23:45:00-07:00" },
        { title: "Late night two", deadline: "2026-09-29T23:59:00-07:00" },
    ]);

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
