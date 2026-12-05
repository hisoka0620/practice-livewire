import { expect, type Page } from "@playwright/test";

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
 * Wait for the popover to follow a resized badge's horizontal movement, then
 * assert the same 20px tolerance the contract requires. Polling avoids
 * sampling between FullCalendar's resize render and the deferred clamp.
 */
export async function expectPopoverFollowsBadge(
    page: Page,
    before: WeekPopoverGeometry,
) {
    await expect
        .poll(async () => {
            const geometry = await readWeekPopoverGeometry(page);
            return Math.abs(
                geometry.pop.left -
                    before.pop.left -
                    (geometry.link.left - before.link.left),
            );
        })
        .toBeLessThanOrEqual(20);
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
