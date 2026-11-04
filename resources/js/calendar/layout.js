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
