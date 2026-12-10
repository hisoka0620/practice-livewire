import { expect, test, type Locator } from "@playwright/test";
import { seedAndOpenCalendar } from "./support/seed";

// The mobile frame is a fixed 44px with overflow:hidden, so a link can be
// "visible" to Playwright yet painted outside the cell or behind the dots.
async function linkGeometry(link: Locator): Promise<{
    insideFrame: boolean;
    overlapsDots: boolean;
    centerDelta: number | null;
}> {
    return link.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        const frame = element.closest(".fc-daygrid-day-frame");
        const frameRect = frame?.getBoundingClientRect();
        const dots = Array.from(
            frame?.querySelectorAll(".fc-priority-dot") ?? [],
        ).map((dot) => dot.getBoundingClientRect());
        return {
            insideFrame: frameRect ? rect.bottom <= frameRect.bottom + 1 : false,
            overlapsDots: dots.some(
                (dot) =>
                    dot.bottom > rect.top &&
                    dot.top < rect.bottom &&
                    dot.right > rect.left &&
                    dot.left < rect.right,
            ),
            centerDelta: frameRect
                ? rect.left + rect.width / 2 - (frameRect.left + frameRect.width / 2)
                : null,
        };
    });
}

test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
});

// Mobile keeps the compact "+N" while the day is narrow and reveals the
// full "+N more" label once the row can fit it: a container query on the
// row wrapper (.fc-daygrid-day-bottom, ~5px narrower than the day cell)
// hides " more" below 50px. Rows measure ~37/47px at 320/390px and
// ~52/59/71px at 424/479/560px, so the visible side starts at 424px.
test("toggles the +N more label at the mobile row-width boundary", async ({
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

    // Narrow rows: only "+N" is painted. The toHaveCSS retries absorb
    // FullCalendar's debounced re-render after each resize, which is what
    // flips the queried row width.
    for (const width of [320, 390]) {
        await page.setViewportSize({ width, height: 844 });
        await expect(moreLink).toBeVisible();
        await expect(label).toHaveCSS("display", "none");
        await expect(moreLink).toHaveText(/^\+\d+ more$/);
        expect(await moreLink.innerText()).toMatch(/^\+\d+$/);
        const geometry = await linkGeometry(moreLink);
        expect(geometry.insideFrame, `link inside cell at ${width}px`).toBe(true);
        expect(geometry.overlapsDots, `link overlaps dots at ${width}px`).toBe(false);
        expect(
            Math.abs(geometry.centerDelta ?? 100),
            `link centered at ${width}px`,
        ).toBeLessThanOrEqual(2);
    }

    // Wider rows: the full "+N more" label fits and is shown. 640 is not
    // sampled: past 639px the fit-based fold keeps all five events visible
    // and renders no link at all.
    for (const width of [424, 479, 560]) {
        await page.setViewportSize({ width, height: 844 });
        await expect(moreLink).toBeVisible();
        await expect(label).toHaveCSS("display", "inline");
        await expect(moreLink).toHaveText(/^\+\d+ more$/);
        expect(await moreLink.innerText()).toMatch(/^\+\d+ more$/);
        const geometry = await linkGeometry(moreLink);
        expect(geometry.insideFrame, `link inside cell at ${width}px`).toBe(true);
        expect(geometry.overlapsDots, `link overlaps dots at ${width}px`).toBe(false);
        expect(
            Math.abs(geometry.centerDelta ?? 100),
            `link centered at ${width}px`,
        ).toBeLessThanOrEqual(2);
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

test("keeps the more link and dots in place when the day is selected", async ({
    page,
}) => {
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    await seedAndOpenCalendar(
        page,
        [1, 2, 3, 4, 5].map((i) => ({
            title: `Selected day event ${i}`,
            deadline: "2026-10-06T10:00:00-07:00",
        })),
    );

    const day = page.locator(
        '#task-calendar .fc-daygrid-day[data-date="2026-10-06"]',
    );
    const moreLink = day.locator(".fc-daygrid-more-link");
    await expect(moreLink).toBeVisible();

    const measure = () =>
        page.evaluate(() => {
            const cell = document.querySelector(
                '#task-calendar .fc-daygrid-day[data-date="2026-10-06"]',
            )!;
            const link = cell.querySelector(".fc-daygrid-more-link")!;
            const number = cell.querySelector(".fc-daygrid-day-number")!;
            const dot = cell.querySelector(".fc-priority-dot")!;
            const linkRect = link.getBoundingClientRect();
            const cellRect = cell.getBoundingClientRect();
            const dotRect = dot.getBoundingClientRect();
            return {
                centerDelta:
                    linkRect.left +
                    linkRect.width / 2 -
                    (cellRect.left + cellRect.width / 2),
                dotX: dotRect.x,
                dotY: dotRect.y,
                dotGap: dotRect.top - number.getBoundingClientRect().bottom,
                gap: getComputedStyle(
                    cell.querySelector(".fc-daygrid-day-events")!,
                ).gap,
            };
        });

    const before = await measure();
    expect(Math.abs(before.centerDelta)).toBeLessThanOrEqual(2);
    // The date number and the first dot must not touch.
    expect(before.dotGap).toBeGreaterThanOrEqual(2);

    await day.locator(".fc-daygrid-day-number").tap();
    await expect(day).toHaveClass(/fc-day-selected/);

    const after = await measure();
    // Selecting a day must not move the dots or the folded-events link.
    expect(Math.abs(after.centerDelta - before.centerDelta)).toBeLessThanOrEqual(1);
    expect(Math.abs(after.dotX - before.dotX)).toBeLessThanOrEqual(1);
    expect(Math.abs(after.dotY - before.dotY)).toBeLessThanOrEqual(1);
    expect(after.gap).toBe("2px");
});
