import type { Page } from "@playwright/test";
import { seedAndOpenCalendar, type SeedTask } from "./seed";

/** Calendar specs that pin "now" to the first day of the fixture month. */
export const PINNED_OCTOBER_2026_NOON = new Date("2026-10-01T12:00:00-07:00");

export const BOUNDARY_TASK_TITLE = "Timezone boundary task";

/** The seeded user's task used by the timezone / interaction / toolbar specs. */
export function boundaryTask(
    deadline = "2026-10-01T08:30:00-07:00",
): SeedTask {
    return {
        title: BOUNDARY_TASK_TITLE,
        deadline,
        priority: "high",
    };
}

/** `count` timed tasks on one day, spaced one hour apart from 08:00. */
export function denseDayTasks(
    day: string,
    count: number,
    prefix = "Dense task",
): SeedTask[] {
    return Array.from({ length: count }, (_, index) => ({
        title: `${prefix} ${index + 1}`,
        deadline: `${day}T${String(8 + index).padStart(2, "0")}:00:00-07:00`,
    }));
}

/** Pin the clock and seed a dedicated account before opening the calendar. */
export async function seedPinnedCalendar(
    page: Page,
    tasks: SeedTask[],
    email?: string,
) {
    await page.clock.install({ time: PINNED_OCTOBER_2026_NOON });
    return seedAndOpenCalendar(page, tasks, email);
}
