import { expect, test } from "@playwright/test";
import { waitForCalendarIdle } from "./support/calendar";
import { PINNED_OCTOBER_2026_NOON } from "./support/fixtures";
import { calendarPage } from "./support/page-objects";
import { seedAndOpenCalendar } from "./support/seed";

test("shows an all-day task in the week view's all-day slot", async ({
    page,
}) => {
    await page.clock.install({ time: PINNED_OCTOBER_2026_NOON });
    await seedAndOpenCalendar(page, [
        {
            title: "All-day deadline",
            // Sep 30 00:00 in the app time zone (Asia/Tokyo).
            deadline: "2026-09-30T00:00:00+09:00",
            is_all_day: true,
        },
    ]);

    await calendarPage.openWeekView(page);

    const allDayCell = page.locator(
        '#task-calendar .fc-timegrid .fc-daygrid-day[data-date="2026-09-30"]',
    );
    const chip = allDayCell.locator(".fc-event", {
        hasText: "All-day deadline",
    });

    await expect(chip).toBeVisible();
    // §4.4/§6.4: an all-day deadline is a date, not a time.
    await expect(chip.locator(".fc-event-time")).toHaveText("All day");

    // Rendered in the all-day slot only, not in the time grid.
    await expect(
        page.locator(
            '#task-calendar .fc-timegrid-col-frame .fc-event:has-text("All-day deadline")',
        ),
    ).toHaveCount(0);

    // The date-only start must not shift to the previous day.
    await expect(
        page.locator(
            '#task-calendar .fc-timegrid .fc-daygrid-day[data-date="2026-09-29"] .fc-event',
        ),
    ).toHaveCount(0);
});

test("creates an all-day task from the modal", async ({ page }) => {
    await page.clock.install({ time: PINNED_OCTOBER_2026_NOON });
    await seedAndOpenCalendar(page, []);

    await page.locator('.fc-daygrid-day[data-date="2026-09-30"]').click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();

    await dialog.getByLabel("Title").fill("Created all-day task");
    await dialog.getByLabel("All day").check();

    // Checking "All day" turns the deadline into a date-only input holding
    // the clicked day (§6.3).
    const deadline = dialog.getByLabel("Deadline");
    await expect(deadline).toHaveAttribute("type", "date");
    await expect(deadline).toHaveValue("2026-09-30");

    await dialog.getByRole("button", { name: "Create" }).click();
    await expect(dialog).toBeHidden();

    await calendarPage.openWeekView(page);

    const chip = page
        .locator('#task-calendar .fc-timegrid .fc-daygrid-day[data-date="2026-09-30"]')
        .locator(".fc-event", { hasText: "Created all-day task" });

    await expect(chip).toBeVisible();
    await expect(chip.locator(".fc-event-time")).toHaveText("All day");
});

test("drags an all-day task to another day without shifting or losing the flag", async ({
    page,
}) => {
    await page.clock.install({ time: PINNED_OCTOBER_2026_NOON });
    await seedAndOpenCalendar(page, [
        {
            title: "Draggable all-day task",
            deadline: "2026-10-02T00:00:00+09:00",
            is_all_day: true,
        },
    ]);
    await waitForCalendarIdle(page);

    const chipOn = (dayIso: string) =>
        page
            .locator(`.fc-daygrid-day[data-date="${dayIso}"]`)
            .locator(".fc-event", { hasText: "Draggable all-day task" });

    const sourceChip = chipOn("2026-10-02");
    await expect(sourceChip).toBeVisible();

    const sourceBox = await sourceChip.boundingBox();
    const targetBox = await page
        .locator('.fc-daygrid-day[data-date="2026-10-05"] .fc-daygrid-day-frame')
        .boundingBox();
    expect(sourceBox).not.toBeNull();
    expect(targetBox).not.toBeNull();

    const dropUpdate = page.waitForResponse(
        (response) =>
            response.url().includes("/livewire/update") &&
            (response.request().postData() ?? "").includes("updateTaskDeadline"),
    );

    await page.mouse.move(
        sourceBox!.x + sourceBox!.width / 2,
        sourceBox!.y + sourceBox!.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(
        targetBox!.x + targetBox!.width / 2,
        targetBox!.y + targetBox!.height / 2,
        { steps: 12 },
    );
    await page.mouse.up();
    await dropUpdate;
    await waitForCalendarIdle(page);

    // The date moves, the deadline stays a date ("All day"), and the old day
    // is left empty (§6.4: id, new start, allDay).
    await expect(chipOn("2026-10-05")).toBeVisible();
    await expect(chipOn("2026-10-05").locator(".fc-event-time")).toHaveText(
        "All day",
    );
    await expect(chipOn("2026-10-02")).toHaveCount(0);

    // The server persisted the date itself, not a shifted instant.
    await page.reload();
    await waitForCalendarIdle(page);
    await expect(chipOn("2026-10-05")).toBeVisible();
    await expect(chipOn("2026-10-05").locator(".fc-event-time")).toHaveText(
        "All day",
    );
    await expect(chipOn("2026-10-02")).toHaveCount(0);
});
