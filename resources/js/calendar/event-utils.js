export function processEventsByView(events, currentView) {
    if (!events.length) {
        return events;
    }

    return events.map((event) => {
        if (currentView === "dayGridMonth") {
            return {
                ...event,
                allDay: true,
                start: event.start,
                end: null,
            };
        }

        if (currentView === "timeGridWeek" && event.start) {
            return {
                ...event,
                // All-day tasks keep their slot placement (§4.7); timed
                // deadlines render as chips in the time grid. Date-only
                // starts stay strings: converting them to a Date would shift
                // the day in time zones behind UTC.
                allDay: event.allDay === true,
                start: event.allDay === true ? event.start : new Date(event.start),
                end: null,
            };
        }

        return event;
    });
}

/**
 * Reposition the FullCalendar "+N more" link in timeGridWeek view as a compact
 * badge that shares the chip row of its own collision slot.
 *
 * By default, FullCalendar's more-link in timeGrid view receives inline
 * `top`/`bottom` styles that stretch it across the hidden events' time range,
 * covering the side-by-side event chips. This function keeps the inline `top` —
 * it anchors the badge to the start of its own collision slot, so separate
 * collision clusters in the same day each keep their own badge — and clears
 * `bottom` so the badge keeps the CSS-owned 22px chip-row height (see
 * applyBadgePlacement) at the right edge of the chip row.
 *
 * This is placement only. The badge is an intentional overlay: the collision
 * slot's visible chips keep their natural side-by-side lanes (roughly
 * half/half for two events) and the badge paints over the right-hand chip at
 * the row's right edge, so no chip geometry is touched here or elsewhere.
 *
 * @param {HTMLElement} el - The more-link element (<a class="fc-timegrid-more-link fc-more-link">)
 * @returns {boolean} true if repositioned, false if not a week view more-link
 */
export function positionMoreOverlayBadge(el) {
    if (!el?.closest) {
        return false;
    }

    // Only apply to timeGridWeek view (month view uses .fc-daygrid-more-link)
    if (!el.closest(".fc-timeGridWeek-view")) {
        return false;
    }

    applyBadgePlacement(el);

    return true;
}

/**
 * Inline placement of one badge. The inline `top` written by FullCalendar is
 * kept as the collision-slot anchor; only the `bottom` stretch is removed.
 * calendar.css mirrors this placement and defeats a re-applied inline `bottom`
 * with `bottom: auto !important`, because FullCalendar re-applies its inline
 * styles when it patches an existing link in place.
 *
 * The badge's height is CSS-owned (the 22px chip row height in calendar.css,
 * keeping the "+N" centered in the chip row): an inline `height: auto` here
 * would beat that rule, so none is written.
 */
function applyBadgePlacement(el) {
    el.style.removeProperty("bottom");

    // Share the chip row: same top as the chips, right-aligned. The app is
    // LTR-only; `left: auto` also defeats FullCalendar's RTL `left: 0` rule.
    el.style.position = "absolute";
    el.style.right = "0";
    el.style.left = "auto";
    el.style.width = "auto";
}

// The week-view "+N more" badge is an overlay by design: the collision slot's
// visible chips keep their natural side-by-side lanes (roughly half/half for
// two events) and the badge sits ON TOP of the right-hand chip, pinned to the
// row's right edge. Nothing narrows the chips to make room — only the
// placement (below) differs from FullCalendar's stretched default.
const BADGE_SELECTOR =
    ".fc-timeGridWeek-view .fc-timegrid-more-link.fc-more-link";

/**
 * Re-apply the "+N more" badge placement and the day-end clamp for chips that
 * would overflow past the day boundary.
 *
 * FullCalendar has no moreLinkDidUpdate hook: when it re-renders in place (a
 * fourth event joins a collision group, an event is dragged, the events are
 * refetched, the window is resized), it rewrites the inline styles of existing
 * elements, and the badge placement and day-end clamp from the previous pass
 * are lost or stale. This function is idempotent and meant to run after every
 * such patch:
 *
 * 1. Re-clamp chips that would overflow past the day's bottom boundary, so
 *    their content stays fully visible (see clampDayEndChips()). Done first:
 *    the clamp shifts chips vertically, so the badge pass must measure the
 *    clamped layout.
 * 2. Re-assert every badge's inline placement — an overlay on the row's
 *    right-hand chip at the right edge (see positionMoreOverlayBadge()).
 *
 * Paired with observeMoreOverlayBadges(), which calls it whenever FullCalendar
 * touches the calendar DOM.
 *
 * @param {HTMLElement} root - Calendar root element (#task-calendar)
 */
export function refreshMoreOverlayBadges(root) {
    if (!root?.querySelectorAll) {
        return;
    }

    // Month view (and every other view) has no timegrid badges and no
    // day-end clamp — its more-link is FullCalendar's native dayGrid one.
    if (!root.querySelector(".fc-timeGridWeek-view")) {
        return;
    }

    // The clamp shifts chips vertically; the badge pass below must measure
    // the clamped layout, so it runs first.
    clampDayEndChips(root);

    for (const badge of root.querySelectorAll(BADGE_SELECTOR)) {
        applyBadgePlacement(badge);
    }
}

// ============================================================
// timeGridWeek: keep late-night chips fully visible at the day boundary.
//
// Timed deadline events render as a 1-minute range (defaultTimedEventDuration)
// with a CSS-forced minimum height (eventMinHeight, 22px in calendar/options.js).
// A chip whose deadline sits within ~eventMinHeight of 24:00 in the week grid
// (from about 23:34 on at the default slot height) starts near the day's
// bottom edge and stretches below it, where the scroller's overflow clips it:
// the chip's time text and title disappear entirely.
//
// clampDayEndChips() pulls such chips up with a translateY() so their bottom
// edge lands on the day boundary and all of the chip stays visible. The chip
// no longer sits exactly on its deadline position — showing the whole chip is
// the better trade. The transform lives on the harness, so it never fights
// FullCalendar's inline top/bottom positioning.
// ============================================================
const DAY_END_CHIP_SELECTOR = ".fc-timeGridWeek-view .fc-timegrid-event";
const DAY_END_FRAME_SELECTOR = ".fc-timegrid-col-frame";
const DAY_END_CLAMP_EPSILON_PX = 1;

/**
 * Clamp every week-view chip that would overflow past its day's bottom
 * boundary so its content stays fully visible.
 *
 * The day boundary is the bottom edge of the chip's `.fc-timegrid-col-frame`
 * (a full-slot-height box whose bottom edge is the 24:00 line). Do NOT
 * measure against the harness's `offsetParent`: in FullCalendar v6 that is
 * `.fc-timegrid-col-events`, a **zero-height** positioned wrapper that the
 * harnesses hang below via inline `inset` tops — its bottom edge is the day's
 * TOP, so measuring against it shifts every chip far above the scroller and
 * hides all of them.
 *
 * Runs on each refresh (FullCalendar drops our transform when it rewrites
 * the harness styles in place, and there is no moreLinkDidUpdate hook),
 * idempotently: the previous clamp is dropped first so every measurement is
 * FullCalendar's own layout, then the overflow is recomputed from the fresh
 * geometry.
 *
 * @param {HTMLElement} root - Calendar root element (#task-calendar)
 * @returns {number} the number of chips that were clamped
 */
export function clampDayEndChips(root) {
    if (!root?.querySelectorAll) {
        return 0;
    }

    let clamped = 0;
    for (const chip of root.querySelectorAll(DAY_END_CHIP_SELECTOR)) {
        const harness =
            chip.closest?.(".fc-timegrid-event-harness") ?? chip;
        if (
            !("style" in harness) ||
            !harness.style ||
            typeof harness.style !== "object"
        ) {
            continue;
        }

        // The day column's full-slot-height frame: its bottom edge is the
        // day boundary (see the JSDoc for why offsetParent is unusable).
        const frame = chip.closest?.(DAY_END_FRAME_SELECTOR);
        if (!frame?.getBoundingClientRect) {
            continue;
        }

        // Drop the previous clamp first so the measurement below is
        // FullCalendar's own geometry, not the stale clamped position.
        Reflect.set(harness.style, "transform", "");

        const overflow =
            chip.getBoundingClientRect().bottom -
            frame.getBoundingClientRect().bottom;
        if (overflow > DAY_END_CLAMP_EPSILON_PX) {
            Reflect.set(
                harness.style,
                "transform",
                `translateY(-${Math.ceil(overflow)}px)`,
            );
            clamped++;
        }
    }

    return clamped;
}

/**
 * Call refreshMoreOverlayBadges() whenever FullCalendar patches the calendar
 * DOM in place: it re-applies inline styles without re-running mount hooks,
 * and there is no moreLinkDidUpdate to hook into, so the badge placement and
 * the day-end chip clamp would be lost or stale. Mutations
 * are coalesced into one requestAnimationFrame, and the observer is paused
 * while the refresh writes its own styles so the loop cannot feed back into
 * itself.
 *
 * Attach before Calendar#render() so the initial render is covered too; the
 * refresh then runs in the frame's callback, before the first paint.
 *
 * @param {HTMLElement} rootEl - Calendar root element (#task-calendar)
 * @returns {MutationObserver|null} null when MutationObserver is unavailable (e.g. Node tests)
 */
export function observeMoreOverlayBadges(rootEl) {
    if (typeof MutationObserver === "undefined" || !rootEl) {
        return null;
    }

    const options = {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ["style"],
    };

    let frame = 0;
    const observer = new MutationObserver(() => {
        if (frame) {
            return;
        }
        frame = requestAnimationFrame(() => {
            frame = 0;
            observer.disconnect();
            try {
                refreshMoreOverlayBadges(rootEl);
            } finally {
                observer.observe(rootEl, options);
            }
        });
    });
    observer.observe(rootEl, options);

    return observer;
}
