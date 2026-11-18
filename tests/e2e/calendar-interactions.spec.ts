import { expect, test, type Page } from "@playwright/test";
import {
    isCalendarLoadResponse,
    reloadAndOpenCalendar,
    signInAndOpenCalendar,
    waitForCalendarIdle,
} from "./support/calendar";
import { seedAndOpenCalendar } from "./support/seed";
import { interpolate, monthDragPoints, touchDrag } from "./support/touch";

// Pin the browser clock so every view/navigation starts on October 2026,
// where the fixture seeded for this spec lives.
const PINNED_OCTOBER_2026_NOON = new Date("2026-10-01T12:00:00-07:00");

// Each spec owns its seeded user (see support/calendar.ts): this spec's
// fixture "Timezone boundary task" sits on Oct 1 and this file's own tests
// are the only other data source, so Sep 29 10:00-11:00 is a quiet window
// in the displayed week and selection drags here never collide with
// anything else's tasks.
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
    const weekLoad = page.waitForResponse(isCalendarLoadResponse);
    await page.locator('[data-calendar-view="timeGridWeek"]').click();
    await weekLoad;
    await expect(page.locator("#task-calendar .fc-timegrid")).toBeVisible();
    // The loading overlay intercepts pointer events; a drag must not start
    // while the week's events are still being fetched.
    await waitForCalendarIdle(page);
    // The week switch triggers datesSet → loadEvents; wait for the first
    // chip to render so a mid-roundtrip re-render cannot detach the cells a
    // drag is about to use.
    await expect(
        page.locator("#task-calendar .fc-event").first(),
    ).toBeVisible();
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

// Touch devices must require a deliberate long press (longPressDelay) before
// a chip can be dragged: a swipe never reschedules a task, while a long
// press + drag moves it and keeps the time-of-day. The gesture itself is
// driven by the shared CDP touch helpers in support/touch.ts (see that file
// for why synthetic TouchEvents and a pinned clock cannot be used here).

/** Full month names, in the order the period title prints them. */
const MONTH_NAMES = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
];

/**
 * Navigate the calendar to October 2026 regardless of the real current
 * month: the gesture must run on real time (long-press timers live on the
 * unpinned clock), so the pinned-October fixture cannot be used and the
 * hop count must be derived from the period title. A fixed hop cap would
 * silently stop being enough as real time advances away from October 2026.
 */
async function navigateToOctober2026(page: Page) {
    const periodTitle = page.locator("[data-calendar-period]");
    const label = ((await periodTitle.textContent()) ?? "").trim();
    const [monthName, yearText] = label.split(" ");
    const monthIndex = MONTH_NAMES.indexOf(monthName ?? "");
    const year = Number.parseInt(yearText ?? "", 10);
    if (monthIndex < 0 || !Number.isFinite(year)) {
        throw new Error(`Unreadable calendar period title: "${label}"`);
    }

    // Signed distance to the target month: positive navigates forward
    // ("next"), negative backwards ("prev") — both directions are reachable.
    const hops = (2026 - year) * 12 + (MONTH_NAMES.indexOf("October") - monthIndex);

    const navButton = page.locator(
        hops >= 0 ? '[data-calendar-nav="next"]' : '[data-calendar-nav="prev"]',
    );
    for (let hop = 0; hop < Math.abs(hops); hop += 1) {
        const previous = (await periodTitle.textContent()) ?? "";
        await navButton.click();
        await expect(periodTitle).not.toHaveText(previous);
    }
    await expect(periodTitle).toContainText("October 2026");
}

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

    // Oct 14 → Oct 21: both cells sit fully inside the rendered month grid
    // at this viewport, and the per-test seeded account means no other test
    // writes to these days.
    const SOURCE_DAY = "2026-10-14";
    const TARGET_DAY = "2026-10-21";

    test("moves a timed chip only after a long press and keeps the time", async ({
        page,
    }) => {
        // The gesture runs on real time (see navigateToOctober2026), so this
        // test owns a freshly seeded account: "Long press chip" on Oct 14 is
        // its only task, and no cleanup is needed because the residue lives
        // on an account nothing else reads.
        await seedAndOpenCalendar(page, [
            {
                title: "Long press chip",
                deadline: `${SOURCE_DAY}T10:00:00-07:00`,
            },
        ]);
        await expect(page.locator("#task-calendar .fc-daygrid")).toBeVisible();
        await navigateToOctober2026(page);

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
        const startPoints = await monthDragPoints(
            page,
            "Long press chip",
            TARGET_DAY,
        );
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
        const livePoints = await monthDragPoints(
            page,
            "Long press chip",
            TARGET_DAY,
        );
        const drop = page.waitForResponse((response) =>
            response.url().includes("/livewire/update"),
        );
        const path = interpolate(livePoints.from, livePoints.to);
        await touchDrag(page, {
            points: [livePoints.from, ...path],
            holdMs: 700,
        });
        await drop;

        // The chip moved and kept its time-of-day. Touch hides the ⋮, so the
        // chip tap opens the action menu and its Edit item opens the modal.
        await expect(movedChip).toHaveCount(1);
        await expect(sourceChip).toHaveCount(0);

        await movedChip.tap();
        await page.getByRole("button", { name: "Edit", exact: true }).tap();
        const editDialog = page.getByRole("dialog");
        await expect(editDialog.getByLabel("Deadline")).toHaveValue(
            `${TARGET_DAY}T10:00`,
        );
        await editDialog.getByRole("button", { name: "Close modal" }).click();
        await expect(editDialog).toBeHidden();
    });
});
