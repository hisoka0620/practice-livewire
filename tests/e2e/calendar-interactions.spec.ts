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
