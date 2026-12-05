import { expect, test } from "@playwright/test";
import { reloadAndOpenCalendar, signInAndOpenCalendar } from "./support/calendar";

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
