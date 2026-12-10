import { expect, test } from "@playwright/test";
import { signInAndOpen } from "./support/auth";
import { seedTasks, uniqueSeedEmail } from "./support/seed";

const DAY_MS = 24 * 60 * 60 * 1000;

// Requirements §5.3: the Tasks screen keeps its search, filters, sorting, and
// page in the URL, replaces the history entry on every change, and falls back
// to defaults for values it cannot use.
test("restores and updates the Tasks state from the URL", async ({ page }) => {
    const email = uniqueSeedEmail("tasks-url");
    const now = Date.now();

    await seedTasks(page, email, [
        {
            title: "Report overdue",
            deadline: new Date(now - DAY_MS).toISOString(),
            status: "todo",
            priority: "high",
        },
        {
            title: "Report future",
            deadline: new Date(now + 3 * DAY_MS).toISOString(),
            status: "in_progress",
            priority: "high",
        },
        {
            title: "Other task",
            status: "todo",
            priority: "low",
        },
    ]);

    await signInAndOpen(page, email, "/tasks");
    await page.goto(
        "/tasks?q=report&status=overdue&priority=high&sort=deadline&direction=asc",
    );

    const search = page.getByPlaceholder("Search tasks...");
    const priority = page.locator('select[name="filters.priority"]');
    const status = page.locator('select[name="filters.taskStatus"]');

    await expect(search).toHaveValue("report");
    await expect(priority).toHaveValue("high");
    await expect(status).toHaveValue("overdue");
    await expect(page.getByLabel("Sort")).toHaveValue("deadline:asc");

    await expect(page.getByText("Report overdue")).toBeVisible();
    await expect(page.getByText("Report future")).toHaveCount(0);
    await expect(page.getByText("Other task")).toHaveCount(0);

    const historyLength = await page.evaluate(() => history.length);

    // The default sort is represented by omitting both parameters.
    await page.getByLabel("Sort").selectOption("created:desc");
    await expect(page).toHaveURL(
        /\/tasks\?q=report&status=overdue&priority=high$/,
    );

    // Filter changes replace the history entry instead of adding one.
    await priority.selectOption("medium");
    await expect(page).toHaveURL(
        /\/tasks\?q=report&status=overdue&priority=medium$/,
    );
    expect(await page.evaluate(() => history.length)).toBe(historyLength);
});

test("pages through Tasks and returns to page 1 when the filters change", async ({
    page,
}) => {
    const email = uniqueSeedEmail("tasks-url");
    const titles = Array.from({ length: 25 }, (_, index) =>
        `Task ${String(index + 1).padStart(2, "0")}`,
    );

    await seedTasks(
        page,
        email,
        titles.map((title) => ({ title, status: "todo" as const })),
    );

    await signInAndOpen(page, email, "/tasks");

    // Oldest first keeps the fixture order deterministic regardless of the
    // created timestamps.
    await page.goto("/tasks?sort=created&direction=asc");

    const summary = (range: string) =>
        page.locator(`[data-pagination-summary="${range}"]`);

    await expect(summary("1-20-of-25")).toBeVisible();
    await expect(page.getByText("Task 01")).toBeVisible();
    await expect(page.getByText("Task 21")).toHaveCount(0);

    const historyLength = await page.evaluate(() => history.length);

    await page.getByRole("button", { name: "Next" }).click();
    await expect(summary("21-25-of-25")).toBeVisible();
    await expect(page.getByText("Task 21")).toBeVisible();
    await expect(page).toHaveURL(
        /\/tasks\?sort=created&direction=asc&page=2$/,
    );
    expect(await page.evaluate(() => history.length)).toBe(historyLength);

    // Changing the search returns to page 1.
    await page.getByPlaceholder("Search tasks...").fill("Task");
    await expect(summary("1-20-of-25")).toBeVisible();
    await expect(page).not.toHaveURL(/page=2/);

    // A page beyond the last page shows the last page.
    await page.goto("/tasks?sort=created&direction=asc&page=99");
    await expect(summary("21-25-of-25")).toBeVisible();

    // A non-numeric page falls back to page 1.
    await page.goto("/tasks?sort=created&direction=asc&page=abc");
    await expect(summary("1-20-of-25")).toBeVisible();
});

test("drops invalid Tasks URL values and shows chips for URL-only filters", async ({
    page,
}) => {
    const email = uniqueSeedEmail("tasks-url");
    await seedTasks(page, email, []);

    await signInAndOpen(page, email, "/tasks");
    await page.goto(
        "/tasks?status=abc&priority=urgent&due=today&completed=week&sort=created&direction=desc&q=",
    );

    // Invalid values and the default sort are removed from the URL.
    await expect(page).toHaveURL(/\/tasks\?due=today&completed=week$/);
    await expect(page.locator('select[name="filters.priority"]')).toHaveValue(
        "",
    );
    await expect(
        page.locator('select[name="filters.taskStatus"]'),
    ).toHaveValue("");
    await expect(page.getByLabel("Sort")).toHaveValue("created:desc");

    // URL-only conditions are shown as removable chips.
    await expect(
        page.getByRole("button", { name: "Due today" }),
    ).toBeVisible();
    await expect(
        page.getByRole("button", { name: "Completed this week" }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Due today" }).click();
    await expect(page).toHaveURL(/\/tasks\?completed=week$/);
    await expect(
        page.getByRole("button", { name: "Due today" }),
    ).toHaveCount(0);
});

test("removes array-style query parameters before Livewire boots", async ({
    page,
}) => {
    const email = uniqueSeedEmail("tasks-url");
    await seedTasks(page, email, []);

    await signInAndOpen(page, email, "/tasks");

    // Livewire's URL tracker would otherwise rewrite this to `page.=3` and
    // leave it in the URL instead of falling back to page 1.
    await page.goto("/tasks?page[]=3");
    await expect(page).toHaveURL(/\/tasks$/);

    // The already-mangled form is removed on the next load as well.
    await page.goto("/tasks?page.=3");
    await expect(page).toHaveURL(/\/tasks$/);
});
