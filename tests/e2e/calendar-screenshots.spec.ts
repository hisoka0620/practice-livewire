import { expect, test, type Page } from "@playwright/test";
import { signInAndOpenCalendar } from "./support/calendar";

// Visual baselines of the month calendar at common mobile widths.
// Regenerate after intentional UI changes with:
//   npm run test:e2e -- tests/e2e/calendar-screenshots.spec.ts --update-snapshots
const widths = [320, 375, 390, 480, 640] as const;

async function assertMobileMonthStructure(page: Page): Promise<void> {
    const styles = await page.evaluate(() => {
        const computed = (selector: string) => {
            const element = document.querySelector(selector);
            return element ? getComputedStyle(element) : null;
        };
        return {
            headerBackground: computed(
                "#task-calendar .fc-scrollgrid-section-header th",
            )?.backgroundColor,
            eventsDisplay: computed(
                "#task-calendar .fc-daygrid-day-events",
            )?.display,
            selectedRadius: computed(
                "#task-calendar .fc-daygrid-day.fc-day-selected",
            )?.borderRadius,
            legendDisplay: computed("[data-calendar-mobile-legend]")?.display,
            viewLabelDisplay: computed(
                "[data-calendar-mobile-view-label]",
            )?.display,
            weekdayLabels: Array.from(
                document.querySelectorAll(
                    "#task-calendar .fc-dayGridMonth-view .fc-col-header-cell-cushion",
                ),
            ).map((element) => element.textContent),
            weekdayTransform: computed(
                "#task-calendar .fc-dayGridMonth-view .fc-col-header-cell-cushion",
            )?.textTransform,
        };
    });

    expect(styles.headerBackground).toBe("rgba(0, 0, 0, 0)");
    expect(styles.eventsDisplay).toBe("flex");
    expect(styles.selectedRadius).toBe("8px");
    expect(styles.legendDisplay).toBe("flex");
    expect(styles.viewLabelDisplay).toBe("block");
    // Three-letter labels in the DOM at every width; the month view renders
    // them uppercase via CSS (week view keeps the locale short labels).
    expect(styles.weekdayLabels).toEqual([
        "Sun",
        "Mon",
        "Tue",
        "Wed",
        "Thu",
        "Fri",
        "Sat",
    ]);
    expect(styles.weekdayTransform).toBe("uppercase");
}

async function assertStableMonth(page: Page, prefix: string): Promise<void> {
    // Pin the browser clock so the calendar always renders the same month.
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    await signInAndOpenCalendar(page, "calendar-screenshot@example.test");

    const seededEvent = page
        .locator('#task-calendar [data-date="2026-10-01"] .fc-event')
        .filter({ hasText: "Timezone boundary task" });

    for (const width of widths) {
        await page.setViewportSize({ width, height: 844 });
        await expect(seededEvent).toBeVisible();
        await page.evaluate(() => document.fonts.ready);

        if (width < 640) {
            await assertMobileMonthStructure(page);
        } else {
            // The compact grid is mobile-only; the tablet layout keeps its
            // toolbar filter bar and hides the in-card legend/view label.
            const displays = await page.evaluate(() => ({
                legend: getComputedStyle(
                    document.querySelector("[data-calendar-mobile-legend]")!,
                ).display,
                label: getComputedStyle(
                    document.querySelector("[data-calendar-mobile-view-label]")!,
                ).display,
            }));
            expect(displays.legend).toBe("none");
            expect(displays.label).toBe("none");
        }

        await expect(page).toHaveScreenshot(`${prefix}-${width}w.png`, {
            fullPage: true,
            animations: "disabled",
            caret: "hide",
        });
    }
}

// The app follows the system scheme by default, so pin one scheme per baseline.
test.describe("dark theme", () => {
    test.use({ colorScheme: "dark" });

    test("renders a stable month calendar at common mobile widths", async ({
        page,
    }) => {
        await assertStableMonth(page, "calendar-month");
    });
});

test.describe("light theme", () => {
    test.use({ colorScheme: "light" });

    test("renders a stable month calendar at common mobile widths", async ({
        page,
    }) => {
        await assertStableMonth(page, "calendar-month-light");
    });
});
