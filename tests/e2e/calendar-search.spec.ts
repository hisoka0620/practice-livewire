import { expect, test } from "@playwright/test";
import { signInAndOpenCalendar } from "./support/calendar";

// Search lives on the Tasks screen only (requirements 4.3). The Calendar is
// narrowed with the toolbar filters instead, so this spec pins the loading
// mechanism with the priority filter: while a filter update is in flight,
// the loading overlay is shown, the update reaches the calendar-view
// component, and events refresh once the response lands.
test("shows loading and refreshes matching calendar events during priority filtering", async ({
    page,
}) => {
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    await page.addInitScript(() => {
        document.addEventListener("livewire:init", () => {
            window.__calendarCommits = [];
            window.Livewire.hook(
                "commit",
                ({ component, commit }) => {
                    window.__calendarCommits?.push({
                        componentId: component.id,
                        componentName: component.name,
                        updates: commit.updates,
                        calls: commit.calls,
                    });
                },
            );
        });
    });

    let releaseFilterResponse: (() => void) | undefined;
    let markFilterRequestStarted: (() => void) | undefined;
    const filterRequestStarted = new Promise<void>((resolve) => {
        markFilterRequestStarted = resolve;
    });
    let shouldHoldFilterResponse = true;

    await page.route("**/livewire/update", async (route) => {
        const postData = route.request().postData() ?? "";

        if (shouldHoldFilterResponse && postData.includes('"filters.priority"')) {
            shouldHoldFilterResponse = false;
            markFilterRequestStarted?.();
            await new Promise<void>((resolve) => {
                releaseFilterResponse = resolve;
            });
        }

        await route.continue();
    });

    await signInAndOpenCalendar(page);
    await expect(
        page.locator('#task-calendar .fc-daygrid-day[data-date="2026-10-01"]'),
    ).toBeVisible();
    await expect(
        page
            .locator("#task-calendar .fc-event")
            .filter({ hasText: "Timezone boundary task" }),
    ).toBeVisible();

    // The filter bar is always visible at the default desktop viewport; the
    // mobile Filters toggle is not rendered here.
    const prioritySelect = page
        .getByRole("combobox")
        .filter({ hasText: "All Priorities" });

    const loadingOverlay = page.locator(
        '#calendar-container [x-ref="tableOverlay"]',
    );
    // The seeded task is high priority, so narrowing to medium empties the
    // calendar and restoring All Priorities brings it back.
    await prioritySelect.selectOption("medium");
    await filterRequestStarted;

    try {
        const calendarId = await page
            .locator("#task-calendar")
            .evaluate((calendar) =>
                calendar.closest("[wire\\:id]")?.getAttribute("wire:id"),
            );
        expect(calendarId).toBeTruthy();

        await expect
            .poll(() =>
                page.evaluate(
                    ({ componentId, filterValue }) => {
                        return window.__calendarCommits?.some(
                            (commit) =>
                                commit.componentId === componentId &&
                                commit.componentName === "calendar-view" &&
                                commit.updates?.["filters.priority"] ===
                                    filterValue,
                        ) ?? false;
                    },
                    {
                        componentId: calendarId,
                        filterValue: "medium",
                    },
                ),
            )
            .toBe(true);

        await expect(loadingOverlay).toBeVisible();
    } finally {
        releaseFilterResponse?.();
    }

    await expect(loadingOverlay).toBeHidden();
    await expect(page.locator("#task-calendar .fc-event")).toHaveCount(0);

    await prioritySelect.selectOption("");
    await expect(
        page
            .locator("#task-calendar .fc-event")
            .filter({ hasText: "Timezone boundary task" }),
    ).toBeVisible();
});
