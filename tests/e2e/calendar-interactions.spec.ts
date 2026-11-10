import { expect, test, type Page } from "@playwright/test";
import { signInAndOpenCalendar } from "./support/calendar";

// Pin the browser clock so every view/navigations start on October 2026 with
// the same seeded data the other suites assume.
const PINNED_OCTOBER_2026_NOON = new Date("2026-10-01T12:00:00-07:00");

// The other specs (and the seeder) occupy Oct 1-3, Sep 28 10:00, Sep 29
// late-night, Sep 30 11:30, and later October days. Sep 29 10:00-11:00 is a
// quiet window in the displayed week, so selection drags here never collide
// with a concurrent spec's tasks.
const SNAP_DAY = "2026-09-29";

/**
 * Absolute point for a time on the week view's day column.
 * the week grid spans 00:00-24:00 linearly (slotMinTime default), so
 * `hour` is a fraction of 24 (10.5 = 10:30).
 */
async function weekSlotPoint(page: Page, dayIso: string, hour: number) {
    const point = await page.evaluate(
        ({ isoDate, fraction }: { isoDate: string; fraction: number }) => {
            const column = document.querySelector<HTMLElement>(
                `#task-calendar .fc-timegrid-col[data-date="${isoDate}"]`,
            );
            const frame = column?.querySelector<HTMLElement>(
                ".fc-timegrid-col-frame",
            );
            if (!column || !frame) {
                return null;
            }
            const rect = frame.getBoundingClientRect();
            return {
                x: rect.left + rect.width / 2,
                y: rect.top + rect.height * fraction,
            };
        },
        { isoDate: dayIso, fraction: hour / 24 },
    );

    expect(point, `week column for ${dayIso}`).not.toBeNull();
    return point as { x: number; y: number };
}

/** Click/drag anchor just below a line: straddling the line pixel resolves to
 * the snap cell above it (a click exactly on 10:00 can select 09:55). */
function justBelow(point: { x: number; y: number }) {
    return { x: point.x, y: point.y + 1 };
}

async function openWeekView(page: Page) {
    await page.locator('[data-calendar-view="timeGridWeek"]').click();
    await expect(page.locator("#task-calendar .fc-timegrid")).toBeVisible();
}

async function reloadAndOpenCalendar(page: Page) {
    await page.reload();
    await page.getByRole("button", { name: "Calendar", exact: true }).click();
}

// The week view is selectable: creation flows through the select handler, so
// a drag (10:00 -> 10:30) must prefill the modal with the selection END,
// while a plain click (a one-snap selection) keeps the pre-selectable
// dateClick behavior of prefilling the clicked slot. Both must also open the
// modal exactly once — dateClick no longer dispatches in this view, and a
// regression there would show two stacked modals.
test("prefills week drag selections with the selection end", async ({
    page,
}) => {
    await page.clock.install({ time: PINNED_OCTOBER_2026_NOON });
    await signInAndOpenCalendar(page);
    await openWeekView(page);

    const start = await weekSlotPoint(page, SNAP_DAY, 10);
    const end = await weekSlotPoint(page, SNAP_DAY, 10.5);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(end.x, end.y, { steps: 10 });
    await page.mouse.up();

    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("Deadline")).toHaveValue(
        "2026-09-29T10:30",
    );
    // The selection highlight is cleared when the modal opens instead of
    // staying painted behind it
    await expect(page.locator("#task-calendar .fc-highlight")).toHaveCount(0);

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(dialog).toHaveCount(0);
});

test("keeps a week-view click on the clicked slot time", async ({ page }) => {
    await page.clock.install({ time: PINNED_OCTOBER_2026_NOON });
    await signInAndOpenCalendar(page);
    await openWeekView(page);

    const clicked = await weekSlotPoint(page, SNAP_DAY, 10);
    const anchor = justBelow(clicked);
    await page.mouse.move(anchor.x, anchor.y);
    await page.mouse.down();
    await page.mouse.up();

    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("Deadline")).toHaveValue(
        "2026-09-29T10:00",
    );

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(dialog).toHaveCount(0);
});

// The month grid stays click-based (dateClick), and only a plain click may
// create: day cell drags must not start a selection (the grid is not
// selectable) nor open the modal.
test("keeps month-view creation click-based without selection", async ({
    page,
}) => {
    await page.clock.install({ time: PINNED_OCTOBER_2026_NOON });
    await signInAndOpenCalendar(page);

    await expect(page.locator("#task-calendar .fc-daygrid")).toBeVisible();

    const source = await page
        .locator('.fc-daygrid-day[data-date="2026-09-29"] .fc-daygrid-day-frame')
        .boundingBox();
    const target = await page
        .locator('.fc-daygrid-day[data-date="2026-10-08"] .fc-daygrid-day-frame')
        .boundingBox();
    expect(source).not.toBeNull();
    expect(target).not.toBeNull();

    await page.mouse.move(source!.x + source!.width / 2, source!.y + 30);
    await page.mouse.down();
    await page.mouse.move(target!.x + target!.width / 2, target!.y + 30, {
        steps: 10,
    });
    await page.mouse.up();

    // No selection, no modal from a month-cell drag
    await expect(page.locator("#task-calendar .fc-highlight")).toHaveCount(0);
    await expect(page.getByRole("dialog")).toHaveCount(0);

    // A plain click still opens the create modal with the current
    // pinned "now" (12:00) as the time-of-day portion
    await page.locator('.fc-daygrid-day[data-date="2026-10-13"]').click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("Deadline")).toHaveValue(
        "2026-10-13T12:00",
    );

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
});

// snapDuration (00:05:00, shared with the selection grid) is what keeps
// minute-level deadlines from being rounded to the 30-minute slot grid.
// A selection drag that ends on the 10:45 line (not a 30-minute boundary)
// must prefill a 5-minute mark (10:40-10:50 for sub-pixel drift): the
// historical default snap grid would round the same end to 10:30 / 11:00.
// Selection persists nothing, so this leaves the shared data untouched.
test("snaps week selection endpoints to 5-minute steps", async ({ page }) => {
    await page.clock.install({ time: PINNED_OCTOBER_2026_NOON });
    await signInAndOpenCalendar(page);
    await openWeekView(page);

    const start = await weekSlotPoint(page, SNAP_DAY, 10);
    const end = await weekSlotPoint(page, SNAP_DAY, 10.75);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(end.x, end.y, { steps: 12 });
    await page.mouse.up();

    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("Deadline")).toHaveValue(
        /^2026-09-29T10:(?:40|45|50)$/,
    );

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
});

// Reloads restore the browsed period, not just the view type: the month grid
// must reopen November after the user navigated there.
test("reopens the displayed month after a reload", async ({ page }) => {
    await page.clock.install({ time: PINNED_OCTOBER_2026_NOON });
    await signInAndOpenCalendar(page);

    const periodTitle = page.locator("[data-calendar-period]");
    await expect(periodTitle).toContainText("October 2026");
    await page.locator('[data-calendar-nav="next"]').click();
    await expect(periodTitle).toContainText("November 2026");

    await reloadAndOpenCalendar(page);
    await expect(periodTitle).toContainText("November 2026");
});

test("reopens the displayed week after a reload", async ({ page }) => {
    await page.clock.install({ time: PINNED_OCTOBER_2026_NOON });
    await signInAndOpenCalendar(page);
    await openWeekView(page);

    const periodTitle = page.locator("[data-calendar-period]");
    await expect(periodTitle).toHaveText("Sep 27 – Oct 3, 2026");
    await page.locator('[data-calendar-nav="next"]').click();
    // Inside one month FullCalendar omits the repeated month part
    await expect(periodTitle).toHaveText("Oct 4 – 10, 2026");

    await reloadAndOpenCalendar(page);
    await expect(periodTitle).toHaveText("Oct 4 – 10, 2026");
    // The restored view is the week grid anchored on that week
    await expect(page.locator("#task-calendar .fc-timegrid")).toBeVisible();
});

type TouchPoint = { x: number; y: number };

// Touch devices must require a deliberate long press (longPressDelay) before
// a chip can be dragged: a swipe never reschedules a task, while a long
// press + drag moves it and keeps the time-of-day. Playwright exposes no
// touchmove-chain API, so the gestures are driven through the Chromium input
// backend (CDP Input.dispatchTouchEvent), which emits the same trusted
// touch/pointer sequence a real device would.
test.describe("touch long-press chip drag", () => {
    test.use({
        // A touch-capable desktop-size tablet (e.g. iPad in landscape): keep
        // hasTouch for real touch input but stay above the mobile breakpoint
        // so the six-row month grid renders in full without page scrolling
        // (Long-press drags on the restrictive mobile fold are verified
        // manually, see docs/mobile-manual-qa.md section J).
        viewport: { width: 1280, height: 900 },
        hasTouch: true,
    });

    /** Drag gesture through the Chromium input backend: a touchStart at
     * `points[0]`, a touchMove at every later point, then a touchEnd. With
     * `holdMs` the finger rests that long between touchStart and the first
     * touchMove so the 400ms longPressDelay fires (moving immediately
     * instead reads as a scroll). The browser clock is intentionally NOT
     * pinned here: the long-press timer and FullCalendar's asynchronous
     * mirror teardown must run against real time, and a frozen clock leaves
     * their timers unflushed. Coordinates are viewport CSS pixels. */
    async function touchDrag(
        page: Page,
        { points, holdMs = 0 }: { points: TouchPoint[]; holdMs?: number },
    ) {
        const cdp = await page.context().newCDPSession(page);
        const begin = points[0]!;
        await cdp.send("Input.dispatchTouchEvent", {
            type: "touchStart",
            touchPoints: [{ x: Math.round(begin.x), y: Math.round(begin.y) }],
        });
        if (holdMs > 0) {
            await page.waitForTimeout(holdMs);
        }
        for (const point of points.slice(1)) {
            await cdp.send("Input.dispatchTouchEvent", {
                type: "touchMove",
                touchPoints: [
                    { x: Math.round(point.x), y: Math.round(point.y) },
                ],
            });
        }
        await cdp.send("Input.dispatchTouchEvent", {
            type: "touchEnd",
            touchPoints: [],
        });
        await cdp.detach();
    }

    /** Straight-line touchMove points from `from` to `to`. */
    function interpolate(from: TouchPoint, to: TouchPoint): TouchPoint[] {
        const steps = 8;
        return Array.from({ length: steps }, (_, index) => ({
            x: from.x + ((to.x - from.x) * (index + 1)) / steps,
            y: from.y + ((to.y - from.y) * (index + 1)) / steps,
        }));
    }

    /** Chip grab point (left edge — away from the ⋮ action) and day-cell
     * drop point, recomputed live so scrolling cannot drift them. */
    async function monthDragPoints(page: Page, targetIso: string) {
        const points = await page.evaluate((targetIso: string) => {
            const chip = Array.from(
                document.querySelectorAll("#task-calendar .fc-event"),
            ).find((element) =>
                element.textContent?.includes("Long press chip"),
            );
            const cell = document.querySelector(
                `#task-calendar .fc-daygrid-day[data-date="${targetIso}"] .fc-daygrid-day-frame`,
            );
            if (!chip || !cell) return null;
            const chipRect = chip.getBoundingClientRect();
            const cellRect = cell.getBoundingClientRect();
            return {
                from: {
                    x: chipRect.x + 12,
                    y: chipRect.y + chipRect.height / 2,
                },
                to: {
                    x: cellRect.x + cellRect.width / 2,
                    y: cellRect.y + Math.min(30, cellRect.height / 2),
                },
            };
        }, targetIso);
        expect(points, `chip + ${targetIso} cell on screen`).not.toBeNull();
        return points as { from: TouchPoint; to: TouchPoint };
    }

    // Oct 14 → Oct 21: neither day is touched by the seeder or the other
    // specs (they own Oct 1-3, Sep 28-30, Oct 6-8, 13, 15, 20), so parallel
    // workers never overlap these cells.
    const SOURCE_DAY = "2026-10-14";
    const TARGET_DAY = "2026-10-21";

    test("moves a timed chip only after a long press and keeps the time", async ({
        page,
    }) => {
        await signInAndOpenCalendar(page);
        await expect(page.locator("#task-calendar .fc-daygrid")).toBeVisible();

        // Other tests pin the browser clock to October 2026, but this gesture
        // must run on real time (the long-press timer lives on the real
        // clock), so reach October through view navigation instead of the
        // pinned initial date.
        const periodTitle = page.locator("[data-calendar-period]");
        for (let hop = 0; hop < 24; hop += 1) {
            const label = (await periodTitle.textContent()) ?? "";
            if (label.includes("October 2026")) break;
            await page.locator('[data-calendar-nav="prev"]').click();
            await expect(periodTitle).not.toHaveText(label);
        }
        await expect(periodTitle).toContainText("October 2026");

        await page.getByRole("button", { name: "Create Task" }).click();
        const createDialog = page.getByRole("dialog");
        await createDialog.getByLabel("Title").fill("Long press chip");
        await createDialog.getByLabel("Deadline").fill(`${SOURCE_DAY}T10:00`);
        const creation = page.waitForResponse((response) =>
            response.url().includes("/livewire/update"),
        );
        await createDialog.getByRole("button", { name: "Create" }).click();
        await creation;
        await expect(createDialog).toBeHidden();

        const chip = page
            .locator("#task-calendar .fc-event")
            .filter({ hasText: "Long press chip" });
        await expect(chip).toHaveCount(1);

        const sourceChip = page
            .locator(`.fc-daygrid-day[data-date="${SOURCE_DAY}"] .fc-event`)
            .filter({ hasText: "Long press chip" });
        const movedChip = page
            .locator(`.fc-daygrid-day[data-date="${TARGET_DAY}"] .fc-event`)
            .filter({ hasText: "Long press chip" });

        // The target cell is fully visible at this viewport, so no mid-gesture
        // scrolling (which would flip FullCalendar into scroll mode) can occur.

        // A swipe without a hold must never reschedule: press, move and
        // release within well under the 400ms longPressDelay, so the drag
        // never engages.
        const startPoints = await monthDragPoints(page, TARGET_DAY);
        const swipe = interpolate(startPoints.from, startPoints.to);
        await touchDrag(page, {
            points: [startPoints.from, swipe[1]!, swipe[3]!, swipe[5]!],
        });
        if (await page.getByRole("dialog").isVisible()) {
            // A swipe ends like a tap when the drag never engages
            const swallowedTap = page.getByRole("dialog");
            await swallowedTap
                .getByRole("button", { name: "Close modal" })
                .click();
            await expect(swallowedTap).toBeHidden();
        }
        await expect(movedChip).toHaveCount(0);

        // Long press + drag: press, keep the finger still past the 400ms
        // longPressDelay (a moving finger instead reads as a scroll), then
        // drag onto Oct 21 and release — on real time, so the delay timer,
        // the mirror's async teardown and the Livewire commit all run free
        const livePoints = await monthDragPoints(page, TARGET_DAY);
        const drop = page.waitForResponse((response) =>
            response.url().includes("/livewire/update"),
        );
        const path = interpolate(livePoints.from, livePoints.to);
        await touchDrag(page, {
            points: [livePoints.from, ...path],
            holdMs: 700,
        });
        await drop;

        // The chip moved and kept its time-of-day
        await expect(movedChip).toHaveCount(1);
        await expect(sourceChip).toHaveCount(0);

        await movedChip.tap();
        const editDialog = page.getByRole("dialog");
        await expect(editDialog.getByLabel("Deadline")).toHaveValue(
            `${TARGET_DAY}T10:00`,
        );
        await editDialog.getByRole("button", { name: "Close modal" }).click();
        await expect(editDialog).toBeHidden();

        // Cleanup: the edited task modal deletes directly
        await movedChip.tap();
        await expect(editDialog.getByText("Edit task")).toBeVisible();
        const deletion = page.waitForResponse((response) =>
            response.url().includes("/livewire/update"),
        );
        await editDialog.getByRole("button", { name: "Delete task" }).click();
        await deletion;
        await expect(editDialog).toBeHidden();
        await expect(chip).toHaveCount(0);
    });
});
