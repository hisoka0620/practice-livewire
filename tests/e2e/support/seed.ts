import { test, type Page } from "@playwright/test";
import { signInAndOpenCalendar, specUserEmail } from "./calendar";
import { E2E_SEED_TOKEN } from "./env";

export type SeedTask = {
    title: string;
    /**
     * ISO string with an explicit UTC offset (e.g. "2026-10-01T10:00:00-07:00").
     * The endpoint converts it to the application timezone, matching what
     * the create-task dialog persists.
     */
    deadline?: string;
    priority?: "low" | "medium" | "high";
    status?: "todo" | "in_progress" | "done";
    /** Stored as the day's 00:00 in the app timezone (requirements §3). */
    is_all_day?: boolean;
    description?: string;
};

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

function slugify(value: string) {
    return value
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "")
        .slice(0, 30);
}

/**
 * Dedicated account email for the calling test: a caller-supplied prefix +
 * test title + worker, repeat and retry indexes. One attempt = one account,
 * so parallel workers, repeats and CI retries never share task data and no
 * test needs cleanup — a failed attempt's residue lives on an account
 * nothing else reads.
 */
export function uniqueSeedEmail(prefix: string): string {
    const info = test.info();
    // Keep the worker/repeat/retry suffix outside the truncation window:
    // losing it would make --repeat-each and retries share an account.
    const suffix = `w${info.parallelIndex}-r${info.repeatEachIndex}-t${info.retry}`;
    const base = [prefix, slugify(info.title)].filter(Boolean).join("-");
    const slug = `${base.slice(0, 60 - suffix.length - 1)}-${suffix}`;
    return `${slug}@example.test`;
}

/**
 * Dedicated account email for the calling test, derived from its spec file
 * name plus the test title (`calendar-<name>-<title>-wN-rN@example.test`).
 */
export function seedEmailForTest(): string {
    const info = test.info();
    const spec = info.file.match(/(calendar-[\w-]+)\.spec\.ts$/)?.[1];
    if (!spec) {
        throw new Error(
            "Could not derive the E2E seed user from the spec file name.",
        );
    }
    return uniqueSeedEmail(spec);
}

/**
 * Seed a test-dedicated account with the given tasks without opening a
 * screen. Callers sign in with their own target path afterwards.
 */
export async function seedTasks(
    page: Page,
    email: string,
    tasks: SeedTask[],
) {
    const response = await page.request.post("/testing/seed", {
        headers: { "X-E2E-Seed-Token": E2E_SEED_TOKEN },
        data: { email, tasks },
    });
    if (!response.ok()) {
        throw new Error(
            `Seeding ${email} failed: ${response.status()} ${await response.text()}`,
        );
    }
}

/**
 * Reset the calling spec's seeded user to its E2ESeeder baseline before a
 * test mutates it. CI retries reuse the same page context, so without this
 * reset the second attempt starts with the first attempt's edits, drags and
 * deletions and fails for reasons unrelated to the behavior under test.
 */
export async function resetSpecUser(page: Page): Promise<void> {
    await seedTasks(page, specUserEmail(), [boundaryTask()]);
}

/**
 * Seed a test-dedicated account with the given tasks, then sign in and open
 * the calendar. Tasks go straight through POST /testing/seed (test-only
 * route, APP_ENV=testing) instead of through the create dialog, so specs
 * no longer burn a Livewire roundtrip per fixture task.
 */
export async function seedAndOpenCalendar(
    page: Page,
    tasks: SeedTask[],
    email?: string,
) {
    const target = email ?? seedEmailForTest();
    await seedTasks(page, target, tasks);

    await signInAndOpenCalendar(page, target);
    return target;
}
