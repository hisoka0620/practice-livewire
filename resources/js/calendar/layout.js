function updateCalendarHeaderHeight(calendarEl) {
    // The weekday header row is the only FullCalendar-owned chrome left above
    // the grid — the command bar is app markup outside #task-calendar. The
    // no-events overlay offsets by this height to center below the row.
    const headerEl = calendarEl.querySelector(".fc-col-header");

    const marginBottom = (element) =>
        element ? parseFloat(getComputedStyle(element).marginBottom) || 0 : 0;
    const height = (headerEl?.offsetHeight ?? 0) + marginBottom(headerEl);

    if (height > 0) {
        calendarEl.style.setProperty("--fc-header-height", `${height}px`);
    }
}

export function createCalendarLayoutObserver(calendarEl) {
    const observer = new ResizeObserver(() => {
        updateCalendarHeaderHeight(calendarEl);
    });

    const headerEl = calendarEl.querySelector(".fc-col-header");
    if (headerEl) observer.observe(headerEl);
    observer.observe(calendarEl);
    updateCalendarHeaderHeight(calendarEl);

    return observer;
}

export function attachCalendarOverlay(calendarEl, overlayEl) {
    const harnessEl = calendarEl?.querySelector(".fc-view-harness");
    if (!harnessEl || !overlayEl) return;
    if (overlayEl.parentElement !== harnessEl) {
        harnessEl.appendChild(overlayEl);
    }
}

/**
 * Triggers FullCalendar's own `updateSize()` when the command surface
 * (toolbar + filter bar) changes height — for example when the filter bar
 * wraps, or when the Clear Filters button appears. It never measures the
 * calendar itself and only observes the command surface: watching the
 * calendar container would create a feedback loop, because updateSize()
 * changes the container's height and would re-trigger the observer.
 * Bursts of notifications are coalesced into one requestAnimationFrame.
 *
 * @param {Element | null | undefined} commandSurfaceEl
 * @param {() => void} onResize
 * @returns {{ disconnect: () => void } | null}
 */
export function createCommandSurfaceUpdateObserver(
    commandSurfaceEl,
    onResize,
) {
    if (!commandSurfaceEl || typeof ResizeObserver !== "function") return null;

    const schedule =
        typeof globalThis.requestAnimationFrame === "function"
            ? globalThis.requestAnimationFrame.bind(globalThis)
            : (callback) => callback();
    let frame = null;

    const observer = new ResizeObserver(() => {
        if (frame !== null) return;
        frame = schedule(() => {
            frame = null;
            onResize();
        });
    });
    observer.observe(commandSurfaceEl);

    return {
        disconnect() {
            if (
                frame !== null &&
                typeof globalThis.cancelAnimationFrame === "function"
            ) {
                globalThis.cancelAnimationFrame(frame);
            }
            frame = null;
            observer.disconnect();
        },
    };
}

