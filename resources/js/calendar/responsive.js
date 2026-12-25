// Responsive sync: coalesce resize/orientation bursts into one FullCalendar
// reconfiguration, and keep mobile in the month view without popovers.

import {
    getCalendarHeight,
    getDayHeaderFormat,
    getDayMaxEvents,
    MOBILE_CALENDAR_MAX_WIDTH,
    MOBILE_DOT_MAX_EVENTS,
} from "./options.js";

export const POPOVER_REPOSITION_DELAY_MS = 150;

/**
 * FullCalendar options for a layout width. Pure so the breakpoint contract
 * (639px mobile, three dot rows) can be tested without a browser.
 * @param {number} viewportWidth
 */
export function responsiveOptions(viewportWidth) {
    return {
        isMobile: viewportWidth <= MOBILE_CALENDAR_MAX_WIDTH,
        dayMaxEvents:
            viewportWidth <= MOBILE_CALENDAR_MAX_WIDTH
                ? MOBILE_DOT_MAX_EVENTS
                : getDayMaxEvents(viewportWidth),
        dayHeaderFormat: getDayHeaderFormat(),
        height: getCalendarHeight(viewportWidth),
    };
}

/** @param {any} host Alpine component instance */
export function scheduleResponsiveSync(host) {
    if (host._responsiveFrame !== null) {
        globalThis.cancelAnimationFrame(host._responsiveFrame);
    }
    host._responsiveFrame = globalThis.requestAnimationFrame(() => {
        host._responsiveFrame = null;
        if (host._destroyed) return;
        host.syncResponsiveView();
        // FullCalendar's own resize listener runs in the same event. Force
        // one final size sync after it so the harness settles (active →
        // passive) instead of staying on the old desktop view.
        if (host._responsiveUpdateTimer) {
            globalThis.clearTimeout(host._responsiveUpdateTimer);
        }
        host._responsiveUpdateTimer = globalThis.setTimeout(() => {
            host._responsiveUpdateTimer = null;
            if (!host._destroyed) {
                host.calendar?.updateSize();
            }
        }, 0);
    });
}

/** @param {any} host Alpine component instance */
export function syncResponsiveView(host) {
    // Chrome's device toolbar (mobile emulation) can leave innerWidth at the
    // old width while the CSS layout viewport has already changed.
    // clientWidth is the layout width the calendar is actually sized to.
    const viewportWidth = document.documentElement.clientWidth;
    const { isMobile, dayMaxEvents, dayHeaderFormat, height } =
        responsiveOptions(viewportWidth);
    const widthChanged =
        host._lastViewportWidth !== null &&
        host._lastViewportWidth !== viewportWidth;
    host._wasMobile = isMobile;
    host._lastViewportWidth = viewportWidth;
    // Set this before any DOM work so the popover observer sees the current
    // breakpoint even when FullCalendar mutates synchronously.
    host.isMobile = isMobile;

    // Mobile never owns a popover. Close on every sync while mobile, not just
    // on the breakpoint transition: a resize burst can re-create it after the
    // first close, and the previous state would miss that.
    if (isMobile) {
        if (host._popoverRepositionTimer) {
            globalThis.clearTimeout(host._popoverRepositionTimer);
            host._popoverRepositionTimer = null;
        }
        host.closeOpenPopover();
    }

    if (!host.calendar) return;

    if (host.calendar.getOption("dayMaxEvents") !== dayMaxEvents) {
        host.calendar.setOption("dayMaxEvents", dayMaxEvents);
    }
    if (
        host.calendar.getOption("dayHeaderFormat")?.weekday !==
        dayHeaderFormat.weekday
    ) {
        host.calendar.setOption("dayHeaderFormat", dayHeaderFormat);
    }
    if (host.calendar.getOption("height") !== height) {
        host.calendar.setOption("height", height);
    }

    if (isMobile && host.calendar.view.type === "timeGridWeek") {
        host.calendar.changeView("dayGridMonth");
    }

    // Between widths where popovers are allowed, an open one follows its
    // source in both views. First pass keeps it inside the harness right away;
    // the deferred pass runs after FullCalendar's own resize re-render.
    if (!isMobile && widthChanged) {
        host.repositionOpenPopover();
        if (host._popoverRepositionTimer) {
            globalThis.clearTimeout(host._popoverRepositionTimer);
        }
        host._popoverRepositionTimer = globalThis.setTimeout(() => {
            host._popoverRepositionTimer = null;
            host.repositionOpenPopover();
        }, POPOVER_REPOSITION_DELAY_MS);
    }
}
