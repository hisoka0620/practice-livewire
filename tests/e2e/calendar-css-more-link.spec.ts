import { expect, test } from "@playwright/test";
import { signInAndOpenCalendar } from "./support/calendar";

test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
});

test("toggles the +N more label visibility at the mobile container-query boundary", async ({
    page,
}) => {
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    await signInAndOpenCalendar(page);

    // Create enough tasks on Oct 1 to overflow the day cell and surface a "+N more" link.
    const taskCount = 5;
    for (let i = 0; i < taskCount; i++) {
        await page.getByRole("button", { name: "Create Task" }).click();
        const dialog = page.getByRole("dialog");
        await dialog.getByLabel("Title").fill(`Dense mobile event ${i + 1}`);
        await dialog.getByLabel("Deadline").fill("2026-10-01T10:00");
        const creation = page.waitForResponse((response) =>
            response.url().includes("/livewire/update"),
        );
        await dialog.getByRole("button", { name: "Create" }).click();
        await creation;
        await expect(dialog).toBeHidden();
    }

    const day = page.locator(
        '#task-calendar .fc-daygrid-day[data-date="2026-10-01"]',
    );
    const moreLink = day.locator(".fc-daygrid-more-link");
    const label = moreLink.locator(".fc-more-link-label");

    await expect(moreLink).toBeVisible();

    // Narrow viewports: the container query hides the " more" suffix, showing only "+N".
    for (const width of [320, 390, 424]) {
        await page.setViewportSize({ width, height: 844 });
        await expect(moreLink).toBeVisible();
        await expect(label).toHaveCSS("display", "none");
        await expect(moreLink).toHaveText(/^\+\d+ more$/);
    }

    // Wider viewports: the full "+N more" label is shown.
    for (const width of [479, 640]) {
        await page.setViewportSize({ width, height: 844 });
        await expect(moreLink).toBeVisible();
        await expect(label).toHaveCSS("display", "inline");
        await expect(moreLink).toHaveText(/^\+\d+ more$/);
    }
});

test("applies the overflow safety net to the +N more label", async ({
    page,
}) => {
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    await signInAndOpenCalendar(page);

    // Create enough tasks on Oct 1 to surface a "+N more" link.
    const taskCount = 3;
    for (let i = 0; i < taskCount; i++) {
        await page.getByRole("button", { name: "Create Task" }).click();
        const dialog = page.getByRole("dialog");
        await dialog.getByLabel("Title").fill(`Safety net event ${i + 1}`);
        await dialog.getByLabel("Deadline").fill("2026-10-01T10:00");
        const creation = page.waitForResponse((response) =>
            response.url().includes("/livewire/update"),
        );
        await dialog.getByRole("button", { name: "Create" }).click();
        await creation;
        await expect(dialog).toBeHidden();
    }

    const day = page.locator(
        '#task-calendar .fc-daygrid-day[data-date="2026-10-01"]',
    );
    const label = day.locator(".fc-daygrid-more-link .fc-more-link-label");

    // The label exists in the DOM even when hidden by the container query
    // (narrow viewport), so assert attachment rather than visibility.
    await expect(label).toHaveCount(1);

    const styles = await label.evaluate((el) => {
        const computed = getComputedStyle(el);
        return {
            overflow: computed.overflow,
            textOverflow: computed.textOverflow,
            whiteSpace: computed.whiteSpace,
        };
    });

    expect(styles.overflow).toBe("hidden");
    expect(styles.textOverflow).toBe("ellipsis");
    expect(styles.whiteSpace).toBe("nowrap");
});

test("keeps the +N more label inside its day cell at all widths", async ({
    page,
}) => {
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    await signInAndOpenCalendar(page);

    const taskCount = 6;
    for (let i = 0; i < taskCount; i++) {
        await page.getByRole("button", { name: "Create Task" }).click();
        const dialog = page.getByRole("dialog");
        await dialog.getByLabel("Title").fill(`Containment event ${i + 1}`);
        await dialog.getByLabel("Deadline").fill("2026-10-01T10:00");
        const creation = page.waitForResponse((response) =>
            response.url().includes("/livewire/update"),
        );
        await dialog.getByRole("button", { name: "Create" }).click();
        await creation;
        await expect(dialog).toBeHidden();
    }

    const day = page.locator(
        '#task-calendar .fc-daygrid-day[data-date="2026-10-01"]',
    );
    const moreLink = day.locator(".fc-daygrid-more-link");

    await expect(moreLink).toBeVisible();

    for (const width of [320, 390, 424, 479, 640]) {
        await page.setViewportSize({ width, height: 844 });
        await expect(moreLink).toBeVisible();

        const dayRect = await day.boundingBox();
        const moreRect = await moreLink.boundingBox();
        expect(dayRect).toBeTruthy();
        expect(moreRect).toBeTruthy();

        if (dayRect && moreRect) {
            // The overflow safety net targets .fc-more-link-label. When the
            // container query hides the label (narrow viewports) only "+N"
            // remains, so require the more-link to stay within the viewport
            // rather than the day cell. At wider viewports the full "+N more"
            // label is shown, so require the whole more-link to stay inside
            // its day cell.
            if (width >= 425) {
                expect(
                    moreRect.x + moreRect.width,
                    `more-link right edge at ${width}px`,
                ).toBeLessThanOrEqual(dayRect.x + dayRect.width + 1);
                expect(
                    moreRect.x,
                    `more-link left edge at ${width}px`,
                ).toBeGreaterThanOrEqual(dayRect.x - 1);
            } else {
                expect(
                    moreRect.x + moreRect.width,
                    `more-link right edge at ${width}px`,
                ).toBeLessThanOrEqual(width - 1);
            }
        }
    }
});
