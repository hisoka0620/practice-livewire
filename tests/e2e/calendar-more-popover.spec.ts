import { expect, test, type Page } from "@playwright/test";
import {
    dispatchOrientationChange,
    expectCalendarSettled,
    resizeBurst,
    setDeviceViewport,
} from "./support/calendar";
import { seedAndOpenCalendar } from "./support/seed";

async function readWeekPopoverGeometry(page: Page) {
    return page.evaluate(() => {
        const popover = document.querySelector(
            "#task-calendar .fc-popover",
        ) as HTMLElement;
        const link = document.querySelector(
            "#task-calendar .fc-timegrid-more-link",
        ) as HTMLElement;
        const harness = popover.offsetParent as HTMLElement;
        const pop = popover.getBoundingClientRect();
        const badge = link.getBoundingClientRect();
        const host = harness.getBoundingClientRect();
        return {
            pop: { left: pop.left, right: pop.right, top: pop.top },
            link: { left: badge.left, top: badge.top },
            harness: { left: host.left, right: host.right },
            clientWidth: document.documentElement.clientWidth,
        };
    });
}

function expectPopoverAtBadgeTop(
    geometry: Awaited<ReturnType<typeof readWeekPopoverGeometry>>,
) {
    // FullCalendar places the popover exactly at the badge's top in week view.
    expect(Math.abs(geometry.pop.top - geometry.link.top)).toBeLessThanOrEqual(2);
}

function expectPopoverTracksBadge(
    geometry: Awaited<ReturnType<typeof readWeekPopoverGeometry>>,
) {
    expectPopoverAtBadgeTop(geometry);
    // The clamp boundary is the harness, not window.innerWidth. FullCalendar's
    // own opening placement can sit a few px past it; the clamp runs on resize.
    expect(geometry.pop.right).toBeLessThanOrEqual(geometry.harness.right + 1);
}

/** Wait for the deferred (post-updateSize) reposition pass before asserting. */
async function expectPopoverSettlesOnBadge(page: Page) {
    // The first poll sample can still be the pre-resize geometry (which also
    // satisfies the checks), so wait past the 150ms deferred pass first.
    await page.waitForTimeout(250);
    await expect
        .poll(async () => {
            const geometry = await readWeekPopoverGeometry(page);
            return Math.abs(geometry.pop.top - geometry.link.top);
        })
        .toBeLessThanOrEqual(2);
    expectPopoverTracksBadge(await readWeekPopoverGeometry(page));
}

test.describe("dense mobile month calendar", () => {
    test.use({
        viewport: { width: 320, height: 844 },
        isMobile: true,
        hasTouch: true,
    });

    test("keeps all events reachable through the scrollable more popover", async ({
        page,
    }) => {
        await page.clock.install({
            time: new Date("2026-10-01T12:00:00-07:00"),
        });
        const longTitle =
            "A deliberately long mobile calendar event title that should truncate on one visible line";
        // The dense cluster lives on Sep 28, the first week row of the
        // October grid, so the popover geometry below stays calibrated; the
        // per-test seeded account means this test is the only writer.
        const titles = [
            "Dense mobile event one",
            "Dense mobile event two",
            "Dense mobile event three",
            "Dense mobile event four",
            "Dense mobile event five",
            "Dense mobile event six",
            "Dense mobile event seven",
            "Dense mobile event eight",
            "Dense mobile event nine",
            "Dense mobile event ten",
            "Dense mobile event eleven",
            "Dense mobile event twelve",
            "Dense mobile event thirteen",
            "Dense mobile event fourteen",
            "Dense mobile event fifteen",
            "Dense mobile event sixteen",
            "Dense mobile event seventeen",
            "Dense mobile event eighteen",
            longTitle,
        ];
        await seedAndOpenCalendar(
            page,
            titles.map((title) => ({
                title,
                deadline: "2026-09-28T10:00:00-07:00",
            })),
        );

        const day = page.locator(
            '#task-calendar .fc-daygrid-day[data-date="2026-09-28"]',
        );
        const moreLink = day.locator(".fc-daygrid-more-link");

        for (const width of [320, 390, 424, 479]) {
            await page.setViewportSize({ width, height: 844 });
            const visibleEvent = day.locator(".fc-event:visible").first();
            await expect(visibleEvent).toBeVisible();
            await expect(page.locator(".fc-priority-badge")).toHaveCount(0);
            await expect(moreLink).toBeVisible();

            // The " more" label must be a real <span> (string content is escaped
            // text for FullCalendar, so the HTML form is required). A container
            // query on the row wrapper hides it below 50px: compact "+N" at
            // 320/390px, full "+N more" from 424px where the row has room.
            const moreLinkHtml = await moreLink.evaluate(
                (link) => link.innerHTML,
            );
            expect(moreLinkHtml).toContain("<span");
            expect(moreLinkHtml).not.toContain("&lt;");
            // FullCalendar re-renders after a debounced resize, so use the
            // retrying assertion instead of a one-shot computed-style read.
            await expect(moreLink.locator(".fc-more-link-label")).toHaveCSS(
                "display",
                width >= 424 ? "inline" : "none",
            );
            // The visible text must be the clean "+N more" label — an escaped
            // markup regression would surface "<span ...>" characters here
            await expect(moreLink).toHaveText(/^\+\d+ more$/);

            // The link must stay inside its day cell, including where the
            // full label is shown (it must not bleed over the next cell).
            const dayRect = await day.boundingBox();
            const moreRect = await moreLink.boundingBox();
            expect(
                moreRect.x + moreRect.width,
                `more-link right edge at ${width}px`,
            ).toBeLessThanOrEqual(dayRect.x + dayRect.width + 1);
            // A 2-digit fold count must still render whole, and the link
            // must finish inside the fixed 44px frame rather than be clipped.
            const geometry = await moreLink.evaluate((link) => {
                const frame = link.closest(".fc-daygrid-day-frame");
                const rect = link.getBoundingClientRect();
                const dots = Array.from(
                    frame?.querySelectorAll(".fc-priority-dot") ?? [],
                ).map((dot) => dot.getBoundingClientRect());
                return {
                    clipped: link.scrollWidth > link.clientWidth + 1,
                    insideFrame: frame
                        ? rect.bottom <= frame.getBoundingClientRect().bottom + 1
                        : false,
                    overlapsDots: dots.some(
                        (dot) =>
                            dot.bottom > rect.top &&
                            dot.top < rect.bottom &&
                            dot.right > rect.left &&
                            dot.left < rect.right,
                    ),
                };
            });
            expect(geometry.clipped, `label clipped at ${width}px`).toBe(false);
            expect(geometry.insideFrame, `link inside cell at ${width}px`).toBe(true);
            expect(geometry.overlapsDots, `link overlaps dots at ${width}px`).toBe(false);
        }

        // Mobile cells are visual only: a dot tap must not open the action
        // menu or the task modal.
        const visibleEvent = day.locator(".fc-event:visible").first();
        await visibleEvent.tap();
        await expect(
            page.getByRole("button", { name: "Mark as Complete" }),
        ).toHaveCount(0);
        await expect(page.getByRole("dialog")).toHaveCount(0);
        await expect(page.locator("#task-calendar .fc-popover")).toBeHidden();

        // "+N more" is visual only too, but both taps select the day.
        await expect(day).toHaveClass(/fc-day-selected/);
        await day.locator(".fc-daygrid-day-bottom").tap();
        await expect(page.locator("#task-calendar .fc-popover")).toBeHidden();
        await expect(page.getByRole("dialog")).toHaveCount(0);
        await expect(day).toHaveClass(/fc-day-selected/);

        // The day below the grid lists every folded task.
        const dayTasks = page.locator("[data-calendar-day-tasks]");
        for (const title of titles) {
            await expect(dayTasks).toContainText(title);
        }
        expect(
            await page.evaluate(
                () => document.documentElement.scrollWidth <= window.innerWidth,
            ),
        ).toBe(true);
    });

    test("closes the more popover with the close button and outside taps", async ({
        page,
    }) => {
        await page.clock.install({
            time: new Date("2026-10-01T12:00:00-07:00"),
        });
        const titles = [
            "Dense close event one",
            "Dense close event two",
            "Dense close event three",
            "Dense close event four",
        ];
        await seedAndOpenCalendar(
            page,
            titles.map((title) => ({
                title,
                deadline: "2026-09-28T10:00:00-07:00",
            })),
        );

        const day = page.locator(
            '#task-calendar .fc-daygrid-day[data-date="2026-09-28"]',
        );
        const moreLink = day.locator(".fc-daygrid-more-link");
        await expect(moreLink).toBeVisible();

        const popover = page.locator("#task-calendar .fc-popover");

        // Neither a dot nor the more link opens a popover on mobile.
        await day.locator(".fc-event:visible").first().tap();
        await expect(popover).toBeHidden();
        await day.locator(".fc-daygrid-day-bottom").tap();
        await expect(popover).toBeHidden();
        await expect(page.getByRole("dialog")).toHaveCount(0);

        // Tapping a dot or the link selects the day and lists its tasks.
        await expect(day).toHaveClass(/fc-day-selected/);
        for (const title of titles) {
            await expect(page.locator("[data-calendar-day-tasks]")).toContainText(
                title,
            );
        }

        // FullCalendar's render pipeline must still work after these taps
        await page.locator('[data-calendar-nav="next"]').click();
        await expect(
            page.locator('input[type="text"][placeholder="Select Date.."]'),
        ).toHaveValue("November 2026");
        await expect(
            page.locator("[data-calendar-period]"),
        ).toContainText("November 2026");
    });

    test("never carries a mobile popover to desktop width", async ({ page }) => {
        await page.clock.install({
            time: new Date("2026-10-01T12:00:00-07:00"),
        });
        await seedAndOpenCalendar(
            page,
            Array.from({ length: 14 }, (_, index) => ({
                title: `Resize event ${index + 1}`,
                deadline: `2026-10-06T${8 + index}:00:00-07:00`,
            })),
        );

        const day = page.locator(
            '#task-calendar .fc-daygrid-day[data-date="2026-10-06"]',
        );
        const moreLink = day.locator(".fc-daygrid-more-link");
        const popover = page.locator("#task-calendar .fc-popover");

        // Mobile: the link is visual only. Clicking its row selects the day
        // but creates no popover DOM at all.
        await expect(moreLink).toBeVisible();
        await day.locator(".fc-daygrid-day-bottom").tap();
        await expect(popover).toHaveCount(0);
        await expect(day).toHaveClass(/fc-day-selected/);

        // Resizing to tablet width must not reveal a stale popover.
        await page.setViewportSize({ width: 768, height: 844 });
        await expect(popover).toHaveCount(0);

        // A fresh desktop click still opens the popover as before.
        await expect(moreLink).toBeVisible();
        await moreLink.click();
        await expect(popover).toBeVisible();
        // Between widths where popovers are allowed it stays open and its
        // box must remain inside the narrower viewport.
        await page.setViewportSize({ width: 640, height: 844 });
        await expect(popover).toBeVisible();
        const bounds = await popover.boundingBox();
        expect(bounds).not.toBeNull();
        expect(bounds!.x).toBeGreaterThanOrEqual(0);
        expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(641);
        expect(
            await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth + 1,
            ),
        ).toBe(true);

        // Shrinking back to mobile closes it: the desktop inline coordinates
        // must not survive as a horizontally overflowing hidden element.
        await page.setViewportSize({ width: 390, height: 844 });
        await expect(popover).toHaveCount(0);
        expect(
            await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth + 1,
            ),
        ).toBe(true);
    });

    test("settles the calendar after rapid desktop-to-mobile resizes", async ({
        page,
    }) => {
        await page.clock.install({
            time: new Date("2026-10-01T12:00:00-07:00"),
        });
        await seedAndOpenCalendar(
            page,
            Array.from({ length: 14 }, (_, index) => ({
                title: `Rapid resize event ${index + 1}`,
                deadline: `2026-10-06T${8 + index}:00:00-07:00`,
            })),
        );

        // DevTools' device toolbar fires resize bursts; open the popover at
        // desktop width and shrink in two quick steps.
        await page.setViewportSize({ width: 1024, height: 900 });
        await page
            .locator('#task-calendar .fc-daygrid-day[data-date="2026-10-06"] .fc-daygrid-more-link')
            .click();
        await expect(
            page.locator("#task-calendar .fc-popover"),
        ).toBeVisible();
        await page.setViewportSize({ width: 639, height: 844 });
        await page.setViewportSize({ width: 390, height: 844 });

        await expect
            .poll(async () =>
                page.evaluate(() => ({
                    passive: Boolean(
                        document
                            .querySelector("#task-calendar .fc-view-harness")
                            ?.classList.contains("fc-view-harness-passive"),
                    ),
                    rows: document.querySelectorAll(
                        "#task-calendar .fc-daygrid-body tbody tr",
                    ).length,
                    popovers: document.querySelectorAll(
                        "#task-calendar .fc-popover",
                    ).length,
                    scrollOK:
                        document.documentElement.scrollWidth <= innerWidth + 1,
                })),
            )
            .toEqual({ passive: true, rows: 6, popovers: 0, scrollOK: true });
    });
});

test("keeps a week-view popover aligned to its more link while the width changes", async ({
    page,
}) => {
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    await seedAndOpenCalendar(
        page,
        Array.from({ length: 6 }, (_, index) => ({
            title: `Week anchor event ${index + 1}`,
            deadline: "2026-10-01T11:30:00-07:00",
        })),
    );

    await page.setViewportSize({ width: 768, height: 900 });
    await page.locator('[data-calendar-view="timeGridWeek"]').click();
    const badge = page.locator("#task-calendar .fc-timegrid-more-link").first();
    await expect(badge).toBeVisible();
    await badge.click();
    const popover = page.locator("#task-calendar .fc-popover");
    await expect(popover).toBeVisible();
    const narrow = await readWeekPopoverGeometry(page);
    expectPopoverAtBadgeTop(narrow);

    // Widening moves the day column (and its badge) right. The popover must
    // move with it instead of keeping the old harness-relative offset.
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect
        .poll(async () => (await readWeekPopoverGeometry(page)).pop.left)
        .toBeGreaterThan(narrow.pop.left + 100);
    await expectPopoverSettlesOnBadge(page);
    const wide = await readWeekPopoverGeometry(page);
    expect(
        Math.abs(
            wide.pop.left - narrow.pop.left - (wide.link.left - narrow.link.left),
        ),
    ).toBeLessThanOrEqual(20);

    // Shrinking again keeps the badge's row and stays inside the harness.
    await page.setViewportSize({ width: 1024, height: 900 });
    await expect
        .poll(async () => (await readWeekPopoverGeometry(page)).clientWidth)
        .toBe(1024);
    await expectPopoverSettlesOnBadge(page);
});

test("keeps a week popover inside the harness under device-toolbar resizes", async ({
    page,
}) => {
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    await seedAndOpenCalendar(
        page,
        Array.from({ length: 6 }, (_, index) => ({
            title: `Week toolbar event ${index + 1}`,
            deadline: "2026-10-03T11:30:00-07:00",
        })),
    );

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator('[data-calendar-view="timeGridWeek"]').click();
    const badge = page.locator("#task-calendar .fc-timegrid-more-link").first();
    await expect(badge).toBeVisible();
    await badge.click();
    const popover = page.locator("#task-calendar .fc-popover");
    await expect(popover).toBeVisible();
    expectPopoverAtBadgeTop(await readWeekPopoverGeometry(page));

    // Chrome's device toolbar emulates mobile device metrics: innerWidth can
    // stay stale while the CSS layout viewport already shrank to 1024/768.
    for (const width of [1024, 768]) {
        await setDeviceViewport(page, width);
        await expect(popover).toBeVisible();
        await expect
            .poll(async () => (await readWeekPopoverGeometry(page)).clientWidth)
            .toBe(width);
        await expectPopoverSettlesOnBadge(page);
    }

    const beforeWide = await readWeekPopoverGeometry(page);
    await setDeviceViewport(page, 1440);
    await expect(popover).toBeVisible();
    await expect
        .poll(async () => (await readWeekPopoverGeometry(page)).clientWidth)
        .toBe(1440);
    await expectPopoverSettlesOnBadge(page);
    const afterWide = await readWeekPopoverGeometry(page);
    expect(
        Math.abs(
            afterWide.pop.left - beforeWide.pop.left -
                (afterWide.link.left - beforeWide.link.left),
        ),
    ).toBeLessThanOrEqual(20);
});

test("settles after a week-view popover is resized to mobile", async ({
    page,
}) => {
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    await seedAndOpenCalendar(
        page,
        Array.from({ length: 6 }, (_, index) => ({
            title: `Week burst event ${index + 1}`,
            deadline: "2026-10-06T10:00:00-07:00",
        })),
    );

    await page.setViewportSize({ width: 1024, height: 900 });
    await page.locator('[data-calendar-view="timeGridWeek"]').click();
    await page.locator('[data-calendar-nav="next"]').click();

    const badge = page.locator("#task-calendar .fc-timegrid-more-link").first();
    await expect(badge).toBeVisible();
    await badge.click();
    await expect(page.locator("#task-calendar .fc-popover")).toBeVisible();

    // Mobile forces month view; week-view popovers must not survive either.
    await resizeBurst(
        page,
        [
            { width: 639, height: 844 },
            { width: 390, height: 844 },
        ],
        { monthRows: 6, popovers: 0 },
    );
});

test("settles after orientationchange while a popover is open", async ({
    page,
}) => {
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    await seedAndOpenCalendar(
        page,
        Array.from({ length: 14 }, (_, index) => ({
            title: `Rotation event ${index + 1}`,
            deadline: `2026-10-06T${8 + index}:00:00-07:00`,
        })),
    );

    await page.setViewportSize({ width: 1024, height: 900 });
    await page
        .locator('#task-calendar .fc-daygrid-day[data-date="2026-10-06"] .fc-daygrid-more-link')
        .click();
    await expect(page.locator("#task-calendar .fc-popover")).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    await dispatchOrientationChange(page);
    await expectCalendarSettled(page, { popovers: 0 });

    // A closed popover is not restored when the screen widens again.
    // The desktop harness is active once the view has settled.
    await page.setViewportSize({ width: 1440, height: 900 });
    await expectCalendarSettled(page, { passive: false, popovers: 0 });
});

test("keeps week chips visible beside the +N more overlays", async ({
    page,
}) => {
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });

    // Two independent collision clusters on Oct 3. Three deadlines at 11:30
    // and three at 15:30 — deliberately mid-hour, the hard case: eventMaxStack
    // 2 folds one event of each cluster into its own "+N more" badge, and a
    // badge pushed below the chips would spill into the next hour band.
    // Which event gets hidden is not deterministic, so the assertions anchor
    // on the clusters' visible chips, never on a specific title.
    const clusters = [
        { prefix: "Week overlay event", deadline: "2026-10-03T11:30" },
        { prefix: "Stacked cluster", deadline: "2026-10-03T15:30" },
    ];
    await seedAndOpenCalendar(
        page,
        clusters.flatMap((cluster) =>
            ["one", "two", "three"].map((suffix) => ({
                title: `${cluster.prefix} ${suffix}`,
                deadline: `${cluster.deadline}:00-07:00`,
            })),
        ),
    );

    await page.locator('[data-calendar-view="timeGridWeek"]').click();
    await expect(page.locator("#task-calendar .fc-timegrid")).toBeVisible();

    const chipA = page
        .locator("#task-calendar .fc-timegrid-event")
        .filter({ hasText: "Week overlay event" })
        .first();
    const chipB = page
        .locator("#task-calendar .fc-timegrid-event")
        .filter({ hasText: "Stacked cluster" })
        .first();
    await expect(chipA).toBeVisible();
    await expect(chipB).toBeVisible();

    const column = chipA.locator("xpath=ancestor::td[1]");
    const moreLinks = column.locator(".fc-timegrid-more-link");
    await expect(moreLinks).toHaveCount(2);

    // Each badge is a compact overlay pinned to its collision row's right
    // edge, painted over its own cluster's right-hand chip, not a full-width
    // strip: it fits within half the day column, aligns with the chip row of
    // its own collision slot, and stays inside its own hour band even for
    // mid-hour deadlines. The visible chips of each cluster keep their
    // natural side-by-side lanes (roughly half/half) — no chip is narrowed.
    // The two badges stay far apart instead of stacking at the day column's
    // top, which would hide one of them behind the other.
    const geometry = await moreLinks.first().evaluate((badgeEl) => {
        if (!(badgeEl instanceof HTMLElement)) {
            throw new Error("Expected the more-link badge to be an HTML element.");
        }
        const columnEl = badgeEl.closest("td");
        if (!columnEl) {
            throw new Error("Expected the more-link badge to be inside a table cell.");
        }
        // The badge's containing block is `.fc-timegrid-col-events` (the chip
        // lane area), whose right edge is inset from the td by its border —
        // "flush right" means flush with that lane edge (and with the right
        // chip, whose harness also spans the lane)
        const lane = badgeEl.offsetParent?.getBoundingClientRect();
        const laneRight = lane?.right;
        const clusterTop = (title) =>
            Array.from(columnEl.querySelectorAll(".fc-timegrid-event"))
                .find((chip) => chip.textContent.includes(title))
                ?.getBoundingClientRect().top ?? null;
        const topA = clusterTop("Week overlay event");
        const topB = clusterTop("Stacked cluster");
        const overlap = (a, b) =>
            Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
                Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)) >
            0.5;
        const chipsOf = (title) =>
            Array.from(columnEl.querySelectorAll(".fc-timegrid-event"))
                .filter((chip) => chip.textContent.includes(title))
                .map((chip) => chip.getBoundingClientRect());
        const clusterChips = {
            A: chipsOf("Week overlay event"),
            B: chipsOf("Stacked cluster"),
        };
        const badges = Array.from(
            columnEl.querySelectorAll(".fc-timegrid-more-link"),
        )
            .map((badge) => badge.getBoundingClientRect())
            .sort((first, second) => first.top - second.top);
        return {
            badges: badges.map((badgeRect) => {
                // An overlay badge must sit over exactly one chip (its
                // cluster's right-hand lane, at the row's right edge) —
                // never over the left lane or a chip of the other cluster
                const coveredChips = Object.values(clusterChips).map(
                    (rects) =>
                        rects.filter((chipRect) => overlap(badgeRect, chipRect))
                            .length,
                );
                return {
                    top: badgeRect.top,
                    height: badgeRect.height,
                    flushRight: Math.abs(badgeRect.right - laneRight) <= 1,
                    coveredA: coveredChips[0],
                    coveredB: coveredChips[1],
                };
            }),
            topA,
            topB,
            laneA: clusterChips.A.map((rect) => rect.width).sort(
                (first, second) => second - first,
            ),
            laneB: clusterChips.B.map((rect) => rect.width).sort(
                (first, second) => second - first,
            ),
        };
    });

    expect(geometry.topA).not.toBeNull();
    expect(geometry.topB).not.toBeNull();
    expect(geometry.badges).toHaveLength(2);
    // Each badge shares its own cluster's chip row (aligned with the chips,
    // not pushed 24px below them — that would cross the next hour line)
    expect(Math.abs(geometry.badges[0].top - geometry.topA)).toBeLessThanOrEqual(3);
    expect(Math.abs(geometry.badges[1].top - geometry.topB)).toBeLessThanOrEqual(3);
    expect(geometry.badges[1].top - geometry.badges[0].top).toBeGreaterThan(40);
    for (const badge of geometry.badges) {
        expect(badge.height).toBeLessThanOrEqual(24);
        // The badge is pinned to the collision row's right edge
        expect(badge.flushRight).toBe(true);
        // It overlays exactly its cluster's right-hand chip (one covered chip
        // in that cluster) and never spills onto the other cluster's chips
        const [coveredA, coveredB] = [badge.coveredA, badge.coveredB];
        expect(coveredA === 1 || coveredB === 1).toBe(true);
        expect(coveredA + coveredB).toBe(1);
    }
    // The visible chips keep their natural half/half lanes — no chip is
    // narrowed to make room for the overlay badge
    expect(geometry.laneA).toHaveLength(2);
    expect(geometry.laneB).toHaveLength(2);
    for (const lane of [geometry.laneA, geometry.laneB]) {
        expect(Math.abs(lane[0] - lane[1])).toBeLessThanOrEqual(1);
    }

    // Clicking a badge opens a popover listing that cluster's hidden event,
    // and the hidden event stays reachable through it
    await moreLinks.first().click();
    const popover = page.locator("#task-calendar .fc-popover");
    await expect(popover).toBeVisible();
    await expect(popover.locator(".fc-event-title")).toHaveCount(1);
    await popover.locator(".fc-event-title").first().click();
    const detailDialog = page.getByRole("dialog");
    await expect(detailDialog).toBeVisible();
    await detailDialog.getByRole("button", { name: "Close modal" }).click();

    // Close the popover by tapping the inert date-picker wrapper (outside
    // the popover, no click handler of its own)
    await page
        .locator("[data-calendar-date-picker]")
        .click({ position: { x: 2, y: 2 } });
    await expect(popover).toBeHidden();

    // A visible chip is still clickable (not blocked by the overlay badges)
    await chipA.locator(".fc-event-title").click();
    const chipDialog = page.getByRole("dialog");
    await expect(chipDialog).toBeVisible();
    await chipDialog.getByRole("button", { name: "Close modal" }).click();
});

test("keeps the +N more badge usable in narrow week columns", async ({
    page,
}) => {
    await page.setViewportSize({ width: 768, height: 1000 });
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });

    // Three mid-hour deadlines (11:30 on Sep 30): eventMaxStack 2 folds one
    // event into a "+1 more" badge. At this width a day column is ~85px, so
    // the badge overlays the right-hand chip's right edge while the two
    // visible chips keep their natural ~half/half lanes; the badge must stay
    // off the chips' priority dots and the chips must stay clickable and
    // expose their full titles through the hover tooltip.
    const prefix = "Narrow badge event";
    await seedAndOpenCalendar(
        page,
        ["one", "two", "three"].map((suffix) => ({
            title: `${prefix} ${suffix}`,
            deadline: "2026-09-30T11:30:00-07:00",
        })),
    );

    await page.locator('[data-calendar-view="timeGridWeek"]').click();
    await expect(page.locator("#task-calendar .fc-timegrid")).toBeVisible();

    const clusterChip = page
        .locator("#task-calendar .fc-timegrid-event")
        .filter({ hasText: prefix })
        .first();
    await expect(clusterChip).toBeVisible();

    const column = clusterChip.locator("xpath=ancestor::td[1]");
    const moreLinks = column.locator(".fc-timegrid-more-link");
    await expect(moreLinks).toHaveCount(1);

    const badge = moreLinks.first();
    const clusterChips = page
        .locator("#task-calendar .fc-timegrid-event")
        .filter({ hasText: prefix });
    await expect(clusterChips).toHaveCount(2);

    const geometry = await badge.evaluate((badgeEl) => {
        if (!(badgeEl instanceof HTMLElement)) {
            throw new Error("Expected the more-link badge to be an HTML element.");
        }
        const columnEl = badgeEl.closest("td");
        if (!columnEl) {
            throw new Error("Expected the more-link badge to be inside a table cell.");
        }
        const badgeRect = badgeEl.getBoundingClientRect();
        // The badge's containing block is `.fc-timegrid-col-events` (the chip
        // lane area), whose right edge is inset from the td by its border —
        // "flush right" means flush with that lane edge (and with the right
        // chip, whose harness also spans the lane)
        const lane = badgeEl.offsetParent?.getBoundingClientRect();
        const laneRight = lane?.right;
        const laneWidth = lane?.width;
        const chipRects = Array.from(
            columnEl.querySelectorAll(".fc-timegrid-event"),
        ).map((chipEl) => chipEl.getBoundingClientRect());
        const overlap = (a, b) =>
            Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
                Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)) >
            0.5;
        return {
            badgeTop: badgeRect.top,
            badgeHeight: badgeRect.height,
            badgeWidth: badgeRect.width,
            badgeRight: badgeRect.right,
            laneRight: laneRight,
            laneWidth: laneWidth,
            columnWidth: columnEl.getBoundingClientRect().width,
            chipTop: Math.min(...chipRects.map((rect) => rect.top)),
            chipWidths: chipRects.map((rect) => rect.width),
            coveredChipCount: chipRects.filter((rect) =>
                overlap(badgeRect, rect),
            ).length,
            dotCoveredByBadge: Array.from(
                columnEl.querySelectorAll(
                    ".fc-timegrid-event .fc-priority-band",
                ),
            ).some((dotEl) => overlap(dotEl.getBoundingClientRect(), badgeRect)),
        };
    });

    // The badge shares its cluster's chip row and stays inside the hour band,
    // pinned to the row's right edge
    expect(Math.abs(geometry.badgeTop - geometry.chipTop)).toBeLessThanOrEqual(3);
    expect(geometry.badgeHeight).toBeLessThanOrEqual(24);
    expect(Math.abs(geometry.badgeRight - geometry.laneRight)).toBeLessThanOrEqual(1);
    expect(geometry.badgeWidth / geometry.columnWidth).toBeLessThanOrEqual(0.5);

    // Overlay design: the two visible chips keep their natural half/half
    // lanes and the badge paints over one of them (its cluster's right-hand
    // chip) — never over both, and never over either chip's priority dot
    for (const chipWidth of geometry.chipWidths) {
        expect(chipWidth).toBeGreaterThanOrEqual(geometry.laneWidth / 2 - 1);
    }
    expect(geometry.coveredChipCount).toBe(1);
    expect(geometry.dotCoveredByBadge).toBe(false);

    // The badge still opens the popover listing the cluster's hidden event
    await badge.click();
    const popover = page.locator("#task-calendar .fc-popover");
    await expect(popover).toBeVisible();
    await expect(popover.locator(".fc-event-title")).toHaveCount(1);
    await popover.locator(".fc-event-title").first().click();
    const detailDialog = page.getByRole("dialog");
    await expect(detailDialog).toBeVisible();
    await detailDialog.getByRole("button", { name: "Close modal" }).click();

    // Close the popover by tapping the inert date-picker wrapper (outside
    // the popover, no click handler of its own)
    await page
        .locator("[data-calendar-date-picker]")
        .click({ position: { x: 2, y: 2 } });
    await expect(popover).toBeHidden();

    // Both chips stay clickable: the left lane is untouched, and the right
    // lane keeps a free strip to the left of the overlaid badge
    const leftBBox = await clusterChips.nth(0).boundingBox();
    const rightBBox = await clusterChips.nth(1).boundingBox();
    const indexes =
        (leftBBox?.x ?? 0) <= (rightBBox?.x ?? 0) ? [0, 1] : [1, 0];

    await clusterChips.nth(indexes[0]).locator(".fc-event-title").click();
    const chipDialog = page.getByRole("dialog");
    await expect(chipDialog).toBeVisible();
    await chipDialog.getByRole("button", { name: "Close modal" }).click();

    await clusterChips
        .nth(indexes[1])
        .click({ position: { x: 8, y: 11 } });
    const rightDialog = page.getByRole("dialog");
    await expect(rightDialog).toBeVisible();
    await rightDialog.getByRole("button", { name: "Close modal" }).click();

    // The chip partially covered by the badge still exposes its full title
    // through the hover tooltip (hover on the uncovered left strip)
    const rightChipTitle =
        (await clusterChips.nth(indexes[1]).locator(".fc-event-title").textContent())?.trim() ??
        "";
    await clusterChips
        .nth(indexes[1])
        .hover({ position: { x: 8, y: 11 } });
    const tooltip = page.locator(".tippy-box");
    await expect(tooltip).toBeVisible();
    await expect(tooltip.locator("strong")).toHaveText(rightChipTitle);
});
