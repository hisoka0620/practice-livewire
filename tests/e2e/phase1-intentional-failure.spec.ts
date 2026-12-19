import { expect, test } from "@playwright/test";

test("phase1 intentional E2E failure (artifact verification)", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle("Phase 1 Intentional Mismatch");
});
