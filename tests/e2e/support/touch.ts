import { expect, type Page } from "@playwright/test";

export type TouchPoint = { x: number; y: number };

/**
 * Drag gesture through the Chromium input backend: a touchStart at
 * `points[0]`, a touchMove at every later point, then a touchEnd. With
 * `holdMs` the finger rests that long between touchStart and the first
 * touchMove so a long-press delay (e.g. FullCalendar's 400ms) can fire —
 * moving immediately instead reads as a scroll.
 *
 * Playwright exposes no touchmove-chain API, and synthetic
 * `dispatchEvent(new TouchEvent(...))` sequences do not work: they are not
 * trusted, and libraries relying on touch capture (FullCalendar attaches
 * its touchmove/touchend listeners to the touchstart target) diverge from
 * the real event stream.
 *
 * The browser clock must NOT be pinned while this runs: long-press timers
 * and asynchronous mirror teardowns only complete against real time (see
 * the "touch long-press chip drag" test in calendar-interactions.spec.ts).
 *
 * Coordinates are viewport CSS pixels.
 */
export async function touchDrag(
    page: Page,
    { points, holdMs = 0 }: { points: TouchPoint[]; holdMs?: number },
) {
    const cdp = await page.context().newCDPSession(page);
    const begin = points[0]!;
    await cdp.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ x: Math.round(begin.x), y: Math.round(begin.y) }],
    });
    if (holdMs > 0) {
        await page.waitForTimeout(holdMs);
    }
    for (const point of points.slice(1)) {
        await cdp.send("Input.dispatchTouchEvent", {
            type: "touchMove",
            touchPoints: [{ x: Math.round(point.x), y: Math.round(point.y) }],
        });
    }
    await cdp.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
    });
    await cdp.detach();
}

/** Straight-line touchMove points from `from` to `to`. */
export function interpolate(from: TouchPoint, to: TouchPoint): TouchPoint[] {
    const steps = 8;
    return Array.from({ length: steps }, (_, index) => ({
        x: from.x + ((to.x - from.x) * (index + 1)) / steps,
        y: from.y + ((to.y - from.y) * (index + 1)) / steps,
    }));
}

/**
 * Grab point for a month-grid chip (left edge — away from the ⋮ action)
 * plus a drop point inside the `targetIso` day cell, recomputed live so
 * scrolling cannot drift them. The chip is found by its visible title.
 *
 * @returns The two points, rejecting when either is off screen
 */
export async function monthDragPoints(
    page: Page,
    title: string,
    targetIso: string,
): Promise<{ from: TouchPoint; to: TouchPoint }> {
    const points = await page.evaluate(
        ({ title, targetIso }: { title: string; targetIso: string }) => {
            const chip = Array.from(
                document.querySelectorAll("#task-calendar .fc-event"),
            ).find((element) => element.textContent?.includes(title));
            const cell = document.querySelector(
                `#task-calendar .fc-daygrid-day[data-date="${targetIso}"] .fc-daygrid-day-frame`,
            );
            if (!chip || !cell) return null;
            const chipRect = chip.getBoundingClientRect();
            const cellRect = cell.getBoundingClientRect();
            return {
                from: {
                    x: chipRect.x + 12,
                    y: chipRect.y + chipRect.height / 2,
                },
                to: {
                    x: cellRect.x + cellRect.width / 2,
                    y: cellRect.y + Math.min(30, cellRect.height / 2),
                },
            };
        },
        { title, targetIso },
    );

    expect(
        points,
        `"${title}" chip + ${targetIso} cell on screen`,
    ).not.toBeNull();
    return points as { from: TouchPoint; to: TouchPoint };
}
