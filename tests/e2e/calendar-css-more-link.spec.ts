import { expect, test } from "@playwright/test";
import { seedAndOpenCalendar } from "./support/seed";

test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
});

// Whether the full "+N more" label fits is a property of the day cell's
// width, not the viewport: a container query on the link's row wrapper
// (.fc-daygrid-day-bottom, ~5px narrower than the day cell) hides the
// " more" suffix while the row is under 65px — the widest realistic label
// ("+99 more") measures ~63.5px, and the compact "+N" (~21px) always fits.
// On a month grid the row is (viewport - chrome) / 7 - 5, so the boundary
// sits near a 530px viewport: hidden at 479px (~58px row), visible at 560px
// (~70px row).
test("toggles the +N more label visibility at the mobile container-query boundary", async ({
    page,
}) => {
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    await seedAndOpenCalendar(
        page,
        [1, 2, 3, 4, 5].map((i) => ({
            title: `Dense mobile event ${i}`,
            deadline: "2026-10-06T10:00:00-07:00",
        })),
    );

    const day = page.locator(
        '#task-calendar .fc-daygrid-day[data-date="2026-10-06"]',
    );
    const moreLink = day.locator(".fc-daygrid-more-link");
    const label = moreLink.locator(".fc-more-link-label");

    await expect(moreLink).toBeVisible();

    // Narrow rows: the container query hides the " more" suffix, showing only
    // "+N". The toHaveCSS retries absorb FullCalendar's debounced re-render
    // after each resize, which is what flips the queried row width.
    for (const width of [320, 390, 424, 479]) {
        await page.setViewportSize({ width, height: 844 });
        await expect(moreLink).toBeVisible();
        await expect(label).toHaveCSS("display", "none");
        await expect(moreLink).toHaveText(/^\+\d+ more$/);
    }

    // Wider rows: the full "+N more" label is shown. (640 is no longer
    // sampled: with the ⋮ trigger hidden on touch the chips are ~18px
    // instead of the old 24px tap-target height, so beyond 639px the
    // fit-based fold (dayMaxEvents true) fits all five events and renders
    // no link at all — the label assertion there would assert nothing.)
    for (const width of [560]) {
        await page.setViewportSize({ width, height: 844 });
        await expect(moreLink).toBeVisible();
        await expect(label).toHaveCSS("display", "inline");
        await expect(moreLink).toHaveText(/^\+\d+ more$/);
    }
});

test("applies the overflow guard to the +N more link", async ({ page }) => {
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    // Four events: the mobile month view folds at MOBILE_DOT_MAX_EVENTS = 3
    // dot rows, so three events would all render and no "+N more" link would
    // exist to guard.
    await seedAndOpenCalendar(
        page,
        [1, 2, 3, 4].map((i) => ({
            title: `Safety net event ${i}`,
            deadline: "2026-10-07T10:00:00-07:00",
        })),
    );

    const day = page.locator(
        '#task-calendar .fc-daygrid-day[data-date="2026-10-07"]',
    );
    const moreLink = day.locator(".fc-daygrid-more-link");

    await expect(moreLink).toBeVisible();

    // The guard lives on the link itself (an inline span's overflow property
    // is inert): a pathological label must clip at the cell edge instead of
    // painting over the adjacent day cell.
    const styles = await moreLink.evaluate((el) => {
        const computed = getComputedStyle(el);
        return {
            maxWidth: computed.maxWidth,
            overflow: computed.overflow,
            whiteSpace: computed.whiteSpace,
        };
    });

    expect(styles.maxWidth).toBe("100%");
    expect(styles.overflow).toBe("hidden");
    expect(styles.whiteSpace).toBe("nowrap");
});

test("keeps the +N more link and its text inside the day cell at all widths", async ({
    page,
}) => {
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    await seedAndOpenCalendar(
        page,
        [1, 2, 3, 4, 5, 6].map((i) => ({
            title: `Containment event ${i}`,
            deadline: "2026-10-08T10:00:00-07:00",
        })),
    );

    const day = page.locator(
        '#task-calendar .fc-daygrid-day[data-date="2026-10-08"]',
    );
    const moreLink = day.locator(".fc-daygrid-more-link");

    for (const width of [320, 390, 479, 560, 640]) {
        await page.setViewportSize({ width, height: 844 });
        // FullCalendar re-renders behind a windowResize debounce; the cell
        // geometry (and with it the queried row width) is stale until then
        // and a raw evaluate read does not retry — poll until the settled
        // geometry satisfies the containment assertions.
        await expect(async () => {
            await expect(moreLink).toBeVisible();

            const geometry = await moreLink.evaluate((link) => {
                const cell = link.closest(".fc-daygrid-day") as HTMLElement;
                const linkRect = link.getBoundingClientRect();
                const cellRect = cell.getBoundingClientRect();
                return {
                    linkLeft: linkRect.x,
                    linkRight: linkRect.x + linkRect.width,
                    cellLeft: cellRect.x,
                    cellRight: cellRect.x + cellRect.width,
                    // With overflow:hidden, scrollWidth > clientWidth means
                    // the text is clipped by the guard — i.e. the label did
                    // not fit
                    clipped: link.scrollWidth > link.clientWidth + 1,
                };
            });

            // The link box stays inside its day cell at every width — the
            // label is hidden exactly when the text would not fit, so no
            // width needs a weaker viewport-level assertion
            expect(
                geometry.linkLeft,
                `more-link left edge at ${width}px`,
            ).toBeGreaterThanOrEqual(geometry.cellLeft - 1);
            expect(
                geometry.linkRight,
                `more-link right edge at ${width}px`,
            ).toBeLessThanOrEqual(geometry.cellRight + 1);
            // The visible text is never clipped mid-glyph: either it fits or
            // the container query has already hidden the " more" suffix
            expect(geometry.clipped, `text clipped at ${width}px`).toBe(false);
        }).toPass();
    }
});
