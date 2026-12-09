import { expect, type Locator, type Page } from "@playwright/test";

/**
 * Geometry of an open week-view more popover relative to its source badge
 * and the harness that clamps it. The harness is authoritative: innerWidth
 * stays stale under Chrome's device-toolbar emulation.
 */
export async function readWeekPopoverGeometry(page: Page) {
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

export type WeekPopoverGeometry = Awaited<
    ReturnType<typeof readWeekPopoverGeometry>
>;

/** FullCalendar places the week popover exactly at the badge's top. */
export function expectPopoverAtBadgeTop(geometry: WeekPopoverGeometry) {
    expect(Math.abs(geometry.pop.top - geometry.link.top)).toBeLessThanOrEqual(2);
}

/** The right edge is clamped to the harness, never to `window.innerWidth`. */
export function expectPopoverTracksBadge(geometry: WeekPopoverGeometry) {
    expectPopoverAtBadgeTop(geometry);
    // FullCalendar's opening placement can sit a few px past the harness; the
    // clamp runs on resize.
    expect(geometry.pop.right).toBeLessThanOrEqual(geometry.harness.right + 1);
}

/**
 * Wait for the deferred reposition pass and assert that the popover is
 * horizontally anchored to the clicked badge (20px tolerance, unchanged).
 * Comparing movement deltas instead is brittle: the opening position may be
 * clamped to the harness right edge, while the resized position is free to
 * sit exactly at the badge.
 */
export async function expectPopoverAnchoredToBadge(page: Page) {
    await expect
        .poll(async () => {
            const geometry = await readWeekPopoverGeometry(page);
            return Math.abs(geometry.pop.left - geometry.link.left);
        })
        .toBeLessThanOrEqual(20);
}

/**
 * Wait for the deferred day-end clamp before reading chip geometry.
 *
 * clampDayEndChips() is applied from the more-overlay MutationObserver in a
 * requestAnimationFrame callback. A chip list can therefore be populated —
 * and `toHaveCount` can pass — while the transform that keeps a late-night
 * chip inside its day frame is still pending. Poll the very bounds the specs
 * assert instead of guessing a fixed sleep.
 */
export async function waitForClampedChips(chips: Locator): Promise<void> {
    await expect
        .poll(async () => {
            const samples = await chips.evaluateAll((chipElements) =>
                chipElements.map((chipElement) => {
                    const frame = chipElement
                        .closest(".fc-timegrid-col-frame")
                        ?.getBoundingClientRect();
                    const chip = chipElement.getBoundingClientRect();
                    if (!frame) {
                        return null;
                    }
                    return {
                        bottom: chip.bottom,
                        top: chip.top,
                        frameBottom: frame.bottom,
                        frameTop: frame.top,
                    };
                }),
            );
            return (
                samples.length > 0 &&
                samples.every(
                    (sample) =>
                        sample !== null &&
                        sample.bottom <= sample.frameBottom + 1 &&
                        sample.top >= sample.frameTop - 1,
                )
            );
        })
        .toBe(true);
}

/** Wait for the deferred (post-updateSize) reposition pass before asserting. */
export async function expectPopoverSettlesOnBadge(page: Page) {
    // The first poll sample can still be pre-resize geometry (which also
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
