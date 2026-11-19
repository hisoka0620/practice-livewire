import { expect, test } from "@playwright/test";
import { signInAndOpen } from "./support/auth";
import { seedTasks, uniqueSeedEmail } from "./support/seed";

const DAY_MS = 24 * 60 * 60 * 1000;

test("shows the summaries, lists, and Dashboard links and edits a row in place", async ({
    page,
}) => {
    const email = uniqueSeedEmail("dashboard");
    const now = Date.now();

    await seedTasks(page, email, [
        {
            title: "E2E overdue task",
            deadline: new Date(now - 2 * DAY_MS).toISOString(),
            status: "todo",
            priority: "high",
        },
        {
            title: "E2E next week task",
            deadline: new Date(now + 3 * DAY_MS).toISOString(),
            status: "in_progress",
            priority: "medium",
        },
        {
            title: "E2E done task",
            deadline: new Date(now - DAY_MS).toISOString(),
            status: "done",
            priority: "low",
        },
    ]);

    await signInAndOpen(page, email, "/dashboard");

    await expect(
        page.getByRole("heading", { name: "Dashboard", level: 1 }),
    ).toBeVisible();
    await expect(page.getByText("E2E overdue task")).toBeVisible();
    await expect(page.getByText("E2E next week task")).toBeVisible();

    // The Overdue card links to Tasks with the matching status filter.
    await page.getByRole("link", { name: /^Overdue/ }).first().click();
    await expect(page).toHaveURL(/\/tasks\?status=overdue$/);
    await expect(page.getByText("E2E overdue task")).toBeVisible();

    await page.getByRole("link", { name: "Dashboard" }).first().click();
    await expect(page).toHaveURL(/\/dashboard$/);

    // A Dashboard row opens the edit modal without leaving the screen.
    await page
        .locator("[data-dashboard-row]")
        .filter({ hasText: "E2E overdue task" })
        .click();

    const dialog = page.getByRole("dialog");
    await expect(
        dialog.getByRole("heading", { name: "Edit task" }),
    ).toBeVisible();

    await dialog.getByLabel("Title").fill("Updated overdue task");
    await dialog.getByRole("button", { name: "Update" }).click();

    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByText("Updated overdue task")).toBeVisible();
});

test("offers the four sort choices and keeps sort and direction in the URL", async ({
    page,
}) => {
    const email = uniqueSeedEmail("dashboard-sort");
    const now = Date.now();

    await seedTasks(page, email, [
        {
            title: "Later deadline task",
            deadline: new Date(now + 2 * DAY_MS).toISOString(),
            status: "todo",
        },
        {
            title: "Sooner deadline task",
            deadline: new Date(now + DAY_MS).toISOString(),
            status: "todo",
        },
    ]);

    await signInAndOpen(page, email, "/tasks");

    const sort = page.getByLabel("Sort");
    await expect(sort).toBeVisible();

    await sort.selectOption("deadline:asc");
    await expect(page).toHaveURL(/sort=deadline&direction=asc/);
    await expect(
        page.locator("[data-task-row]").first(),
    ).toContainText("Sooner deadline task");

    await sort.selectOption("deadline:desc");
    await expect(page).toHaveURL(/sort=deadline&direction=desc/);
    await expect(
        page.locator("[data-task-row]").first(),
    ).toContainText("Later deadline task");

    await sort.selectOption("created:asc");
    await expect(page).toHaveURL(/sort=created&direction=asc/);

    // The chips for URL-only conditions can be removed.
    await page.goto("/tasks?due=today");
    await expect(page.getByRole("button", { name: /Due today/ })).toBeVisible();
    await page.getByRole("button", { name: /Due today/ }).click();
    await expect(page).toHaveURL(/\/tasks$/);
    await expect(page.getByRole("button", { name: /Due today/ })).toBeHidden();
});
