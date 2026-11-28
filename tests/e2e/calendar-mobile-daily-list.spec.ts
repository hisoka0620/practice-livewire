import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { seedAndOpenCalendar } from "./support/seed";

// The mobile month view (≤ 639px) renders one priority dot per event (the
// dot branch of eventContent in calendar/options.js) and a selected-day task
// list panel under the grid (resources/js/calendar.js selectDay /
// refreshDayTasks). These specs pin the mechanism: the dot fold cap, the
// initial today selection, selection switches on day taps, month navigation
// clearing, the Today re-selection, and the empty-day "Add task" shortcut.
test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
});

const selectedCell = (page: Page, day: string) =>
    page.locator(`#task-calendar .fc-daygrid-day[data-date="${day}"]`);

// .fc-day-selected sits on the day cell itself, not on a descendant
const isSelected = (page: Page, day: string) =>
    page.locator(`#task-calendar .fc-day-selected[data-date="${day}"]`);

test("selects today, follows day taps, and clears on month navigation", async ({
    page,
}) => {
    await page.clock.install({
        time: new Date("2026-10-15T12:00:00-07:00"),
    });
    await seedAndOpenCalendar(page, [
        { title: "Selection flow today task", deadline: "2026-10-15T09:00:00-07:00" },
        { title: "Selection flow later task", deadline: "2026-10-22T15:00:00-07:00" },
    ]);

    const dayList = page.locator("[data-calendar-day-list]");
    await expect(dayList).toBeVisible();
    const heading = page.locator("[data-calendar-day-heading]");

    // Today is selected on open: its cell is highlighted and its tasks are
    // listed below the grid
    await expect(isSelected(page, "2026-10-15")).toHaveCount(1);
    await expect(heading).toHaveText("Thursday, Oct 15");
    await expect(page.locator("[data-calendar-day-tasks]")).toContainText(
        "Selection flow today task",
    );

    // Tapping another day's number moves the selection and the list (the
    // event-free Oct 16 keeps the tap on the date cell, not on a dot)
    await selectedCell(page, "2026-10-16")
        .locator(".fc-daygrid-day-number")
        .tap();
    await expect(isSelected(page, "2026-10-16")).toHaveCount(1);
    await expect(isSelected(page, "2026-10-15")).toHaveCount(0);
    await expect(heading).toHaveText("Friday, Oct 16");

    // The empty day shows the empty state with the create shortcut
    await expect(
        page.locator("[data-calendar-day-empty-label]"),
    ).toHaveText("No tasks for this day.");
    await page.locator("[data-calendar-day-add]").tap();
    const createDialog = page.getByRole("dialog");
    await expect(createDialog).toBeVisible();
    // A future day keeps the current clock time (shared prefill rule with
    // the desktop date click: combineMonthClickDeadline)
    await expect(createDialog.getByLabel("Deadline")).toHaveValue(
        /^2026-10-16T12:00/,
    );
    await createDialog.getByRole("button", { name: "Close modal" }).click();
    await expect(createDialog).toBeHidden();

    // Navigating to another month clears the selection: the highlighted cell
    // is gone and the list turns into the tap hint
    await page.locator('[data-calendar-nav="prev"]').click();
    await expect(page.locator("[data-calendar-period]")).toContainText(
        "September 2026",
    );
    await expect(
        page.locator("#task-calendar .fc-daygrid-day.fc-day-selected"),
    ).toHaveCount(0);
    await expect(page.locator("[data-calendar-day-hint]")).toHaveText(
        "Tap a date to see that day's tasks.",
    );
    await expect(page.locator("[data-calendar-day-tasks]")).toHaveCount(0);

    // Today brings the October view back and re-selects today
    // The mobile row uses its own Today button; the desktop one is hidden.
    await page.getByRole("button", { name: "Today" }).click();
    await expect(page.locator("[data-calendar-period]")).toContainText(
        "October 2026",
    );
    await expect(isSelected(page, "2026-10-15")).toHaveCount(1);
    await expect(heading).toHaveText("Thursday, Oct 15");
    await expect(page.locator("[data-calendar-day-tasks]")).toContainText(
        "Selection flow today task",
    );
});

test("caps the day cell at three priority dots and folds the rest into +N more", async ({
    page,
}) => {
    await page.clock.install({
        time: new Date("2026-10-15T12:00:00-07:00"),
    });
    const titles = [
        "Folded dot event one",
        "Folded dot event two",
        "Folded dot event three",
        "Folded dot event four",
        "Folded dot event five",
    ];
    await seedAndOpenCalendar(
        page,
        titles.map((title, index) => ({
            title,
            deadline: `2026-10-20T${10 + index}:00:00-07:00`,
        })),
    );

    const day = selectedCell(page, "2026-10-20");
    // MOBILE_DOT_MAX_EVENTS = 3 dot rows + the "+N more" row per day cell.
    // FullCalendar keeps the folded segs in the DOM under visibility:hidden
    // harnesses, so count the visible dots only.
    await expect(day.locator(".fc-priority-dot:visible")).toHaveCount(3);
    const moreLink = day.locator(".fc-daygrid-more-link");
    await expect(moreLink).toBeVisible();
    await expect(moreLink).toHaveText(/^\+\d+ more$/);

    // The hidden events stay reachable through the "+N more" popover, whose
    // rows un-hide the dot markup's time and title nodes
    await moreLink.tap();
    const popover = page.locator("#task-calendar .fc-popover");
    await expect(popover).toBeVisible();
    for (const title of titles) {
        await expect(popover).toContainText(title);
    }
    for (const row of await popover.locator(".fc-daygrid-event").all()) {
        await expect(row.locator(".fc-priority-dot")).toBeVisible();
        await expect(row.locator(".fc-event-title")).toBeVisible();
    }
});

test("orders the daily list by time and then by priority", async ({ page }) => {
    await page.clock.install({
        time: new Date("2026-10-15T12:00:00-07:00"),
    });
    // Same-instant pairs sort by the higher priority first; identical
    // priorities fall back to the deterministic id order
    await seedAndOpenCalendar(page, [
        { title: "Nine low", priority: "low", deadline: "2026-10-15T09:00:00-07:00" },
        { title: "Ten low", priority: "low", deadline: "2026-10-15T10:00:00-07:00" },
        { title: "Ten high", priority: "high", deadline: "2026-10-15T10:00:00-07:00" },
        { title: "Ten medium", priority: "medium", deadline: "2026-10-15T10:00:00-07:00" },
        { title: "Six high", priority: "high", deadline: "2026-10-15T16:00:00-07:00" },
    ]);

    await expect(
        page.locator("[data-calendar-day-heading]"),
    ).toHaveText("Thursday, Oct 15");

    const rowTitles = await page
        .locator("[data-calendar-day-tasks] li")
        .evaluateAll((rows) =>
            rows.map(
                (row) =>
                    // The title span is the row button's last child (after the
                    // priority dot and the time label)
                    row.querySelector("button span:last-child")?.textContent ??
                    "",
            ),
        );
    expect(rowTitles).toEqual([
        "Nine low",
        "Ten high",
        "Ten medium",
        "Ten low",
        "Six high",
    ]);
});
