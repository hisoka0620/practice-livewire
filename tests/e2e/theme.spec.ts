import { expect, test } from "@playwright/test";
import { signInAndOpen } from "./support/auth";
import { seedTasks, uniqueSeedEmail } from "./support/seed";

// The app ships System/Light/Dark. The System default must follow the
// browser scheme, and an explicit choice must override and persist it.
test.describe("system preference", () => {
    test.use({ colorScheme: "light" });

    test("follows the browser scheme when the setting is System", async ({
        page,
    }) => {
        const email = uniqueSeedEmail("theme-system");
        await seedTasks(page, email, []);
        await signInAndOpen(page, email, "/settings/appearance");

        await expect(page.locator("html")).not.toHaveClass(/dark/);

        await page.emulateMedia({ colorScheme: "dark" });

        await expect(page.locator("html")).toHaveClass(/dark/);
    });
});

test("an explicit appearance persists across navigation", async ({ page }) => {
    const email = uniqueSeedEmail("theme-explicit");
    await seedTasks(page, email, []);
    await signInAndOpen(page, email, "/settings/appearance");

    await page.getByText("Dark", { exact: true }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);

    await page.goto("/settings/appearance");
    await expect(page.locator("html")).toHaveClass(/dark/);

    await page.getByText("Light", { exact: true }).click();
    await expect(page.locator("html")).not.toHaveClass(/dark/);

    await page.goto("/settings/profile");
    await expect(page.locator("html")).not.toHaveClass(/dark/);
});
