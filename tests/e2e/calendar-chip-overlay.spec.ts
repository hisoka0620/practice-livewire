import { expect, test } from "@playwright/test";
import { seedAndOpenCalendar } from "./support/seed";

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
