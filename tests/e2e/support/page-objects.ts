import { expect, type Page } from "@playwright/test";
import {
    isCalendarLoadResponse,
    waitForCalendarIdle,
} from "./calendar";

/** Stable locators and shared flows for the calendar screen. */
export const calendarPage = {
    day(page: Page, isoDate: string) {
        return page.locator(
            `#task-calendar .fc-daygrid-day[data-date="${isoDate}"]`,
        );
    },

    event(page: Page, title: string) {
        return page
            .locator("#task-calendar .fc-event")
            .filter({ hasText: title });
    },

    datePicker(page: Page) {
        return page.getByRole("textbox", { name: "Select Date.." });
    },

    loadingOverlay(page: Page) {
        return page.locator('#calendar-container [x-ref="tableOverlay"]');
    },

    /** Switch to the week view and wait for its events and overlay to settle. */
    async openWeekView(page: Page) {
        const weekLoad = page.waitForResponse(isCalendarLoadResponse);
        await page.locator('[data-calendar-view="timeGridWeek"]').click();
        await weekLoad;
        await expect(page.locator("#task-calendar .fc-timegrid")).toBeVisible();
        // The overlay intercepts pointer events; a drag must not start while
        // the week's events are still being fetched.
        await waitForCalendarIdle(page);
        // The week switch triggers datesSet → loadEvents; wait for the first
        // chip so a mid-roundtrip re-render cannot detach the cells in use.
        await expect(
            page.locator("#task-calendar .fc-event").first(),
        ).toBeVisible();
    },
};
