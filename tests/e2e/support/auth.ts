import { expect, type Page } from "@playwright/test";

/**
 * Sign in as a seeded E2E user and land on the requested screen. The
 * unauthenticated request is redirected to /login, and Laravel returns to
 * the requested URL after a successful login.
 */
export async function signInAndOpen(
    page: Page,
    email: string,
    path: string,
): Promise<void> {
    await page.goto(path);
    await page.getByLabel("Email address").fill(email);
    await page.getByRole("textbox", { name: "Password" }).fill("password");
    await page.getByRole("button", { name: "Log in" }).click();

    await expect(page).toHaveURL(new RegExp(`${path.replace("/", "\\/")}$`));
}
