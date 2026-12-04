// Calendar overlays: the delayed loading spinner, the empty-period message,
// and the observers that keep their anchors in sync with FullCalendar DOM.

import {
    attachCalendarOverlay,
    createCalendarLayoutObserver,
    createCommandSurfaceUpdateObserver,
} from "./layout.js";

/**
 * Copy for the empty-period overlay. Kept pure so the contract is testable.
 * @param {"month" | "week"} period
 */
export function noEventsCopy(period) {
    return {
        title: `No deadline tasks this ${period}.`,
        sub: `Try a different ${period} or adjust your filters.`,
    };
}

/** @param {any} host Alpine component instance */
export function attachOverlayToHarness(host) {
    const calendarEl = host.$el?.querySelector("#task-calendar");
    const overlayEl = host.$refs?.tableOverlay;
    attachCalendarOverlay(calendarEl, overlayEl);
}

/** @param {any} host Alpine component instance */
export function observeCalendarLayout(host) {
    const calendarEl = host.$el?.querySelector("#task-calendar");
    if (!calendarEl) return;

    host._layoutResizeObserver?.disconnect();
    host._layoutResizeObserver = createCalendarLayoutObserver(calendarEl);

    // The command surface changes height when the filter bar wraps
    // (640–1279px) or when Clear Filters appears; ask FullCalendar to
    // remeasure instead of computing cell heights here. Only the command
    // surface is observed — watching #calendar-container would loop because
    // updateSize() resizes it.
    host._commandSurfaceResizeObserver?.disconnect();
    host._commandSurfaceResizeObserver = createCommandSurfaceUpdateObserver(
        host.$el?.querySelector("#calendar-command-surface"),
        () => {
            if (!host._destroyed) {
                host.calendar?.updateSize();
            }
        },
    );
}

/**
 * @param {any} host Alpine component instance
 * @param {boolean} show false when events exist, true when none
 */
export function toggleNoEventsMessage(host, show) {
    const calendarEl = host.$el.querySelector("#task-calendar");
    if (!calendarEl) return;

    const existing = calendarEl.querySelector(".fc-no-events-overlay");
    const period = host.calendar?.view.type === "timeGridWeek" ? "week" : "month";
    const copy = noEventsCopy(period);

    if (!show) {
        existing?.remove();
        return;
    }

    if (existing) {
        // Refresh the copy when the visible period changed (week ⇔ month).
        if (existing.dataset.period !== period) {
            existing.dataset.period = period;
            existing.querySelector(".fc-no-events-overlay__title").textContent =
                copy.title;
            existing.querySelector(".fc-no-events-overlay__sub").textContent =
                copy.sub;
        }
        return;
    }

    const overlay = document.createElement("div");
    overlay.className = "fc-no-events-overlay";
    overlay.dataset.period = period;
    overlay.innerHTML = /* HTML */ `
        <div class="fc-no-events-overlay__icon">
            <svg
                xmlns="http://www.w3.org/2000/svg"
                width="28"
                height="28"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#71717a"
                stroke-width="1.5"
                stroke-linecap="round"
                stroke-linejoin="round"
            >
                <rect x="3" y="4" width="18" height="18" rx="2" />
                <path d="M16 2v4M8 2v4M3 10h18" />
                <line
                    x1="8"
                    y1="15"
                    x2="16"
                    y2="15"
                    stroke-dasharray="2 2"
                />
            </svg>
        </div>
        <p class="fc-no-events-overlay__title">
            ${copy.title}
        </p>
        <p class="fc-no-events-overlay__sub">
            ${copy.sub}
        </p>
    `;
    calendarEl.appendChild(overlay);
}
