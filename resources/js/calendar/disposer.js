// Teardown for the calendar Alpine component. FullCalendar rebuilds the view
// on navigation and resize, so the same DOM bindings must be released both on
// re-init and on final destruction. Keeping one disposer makes that symmetric.

/**
 * Release DOM-bound listeners and observers that FullCalendar may have
 * re-created. Safe to call repeatedly.
 * @param {any} host Alpine component instance
 */
export function resetCalendarBindings(host) {
    host.removeCalendarMouseDownListener();
    host.removeCalendarDayClickListener();
    if (host._popoverRepositionTimer) {
        globalThis.clearTimeout(host._popoverRepositionTimer);
        host._popoverRepositionTimer = null;
    }
    host._moreBadgeObserver?.disconnect();
    host._moreBadgeObserver = null;
}

/** @param {any} host Alpine component instance */
export function disposeCalendarResources(host) {
    if (typeof host._offCommitHook === "function") {
        host._offCommitHook();
        host._offCommitHook = null;
    }
    document.removeEventListener("scroll", host._onScroll, true);
    if (host._onWindowResize) {
        window.removeEventListener("resize", host._onWindowResize);
        host._onWindowResize = null;
    }
    if (host._onOrientationChange) {
        window.removeEventListener("orientationchange", host._onOrientationChange);
        host._onOrientationChange = null;
    }
    if (host._responsiveFrame !== null) {
        globalThis.cancelAnimationFrame(host._responsiveFrame);
        host._responsiveFrame = null;
    }
    if (host._responsiveUpdateTimer) {
        globalThis.clearTimeout(host._responsiveUpdateTimer);
        host._responsiveUpdateTimer = null;
    }
    host._popoverObserver?.disconnect();
    host._popoverObserver = null;
    resetCalendarBindings(host);
    host._layoutResizeObserver?.disconnect();
    host._layoutResizeObserver = null;
    host._commandSurfaceResizeObserver?.disconnect();
    host._commandSurfaceResizeObserver = null;
    host.flatPickr?.destroy();
    host.flatPickr = null;
    host.calendar?.destroy();
    host.calendar = null;
    host._eventTooltipController?.destroy();
    host._eventTooltipController = null;
}
