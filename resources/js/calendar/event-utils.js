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
                allDay: false,
                start: new Date(event.start),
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
 * `bottom` so the badge shrinks to its content height at the right edge of the
 * chip row.
 *
 * This is placement only. Freeing the row space by narrowing the chips that
 * would sit under the badge is done by refreshMoreOverlayBadges(): the
 * narrowing must be recomputed whenever FullCalendar re-renders, and this
 * mount-only hook does not re-run when FullCalendar patches an existing link
 * in place (there is no moreLinkDidUpdate hook).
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
 */
function applyBadgePlacement(el) {
    el.style.removeProperty("bottom");

    // Share the chip row: same top as the chips, right-aligned. The app is
    // LTR-only; `left: auto` also defeats FullCalendar's RTL `left: 0` rule.
    el.style.position = "absolute";
    el.style.right = "0";
    el.style.left = "auto";
    el.style.height = "auto";
    el.style.width = "auto";
}

// Horizontal breathing room between the badge and the narrowed chip, and the
// minimum width a chip keeps so its title stays readable.
const BADGE_GAP_PX = 2;
const BADGE_CHIP_MIN_WIDTH = 28;

// Marks a harness narrowed for a badge. The harness's original inline `right`
// ("" when FullCalendar wrote none) is kept so the narrowing can be rolled
// back and recomputed from FullCalendar's own layout on every refresh.
const NARROWED_BASE_ATTR = "badgeOriginalRight";
const NARROWED_SELECTOR = "[data-badge-original-right]";
const BADGE_SELECTOR =
    ".fc-timeGridWeek-view .fc-timegrid-more-link.fc-more-link";

/**
 * Re-apply the "+N more" badge placement and the chip narrowing it needs.
 *
 * FullCalendar has no moreLinkDidUpdate hook: when it re-renders in place (a
 * fourth event joins a collision group, an event is dragged, the events are
 * refetched, the window is resized), it rewrites the inline styles of existing
 * elements, and both the badge placement and the chip narrowing from the
 * previous pass are lost or stale. This function is idempotent and meant to
 * run after every such patch:
 *
 * 1. Re-assert every badge's inline placement.
 * 2. Per container, roll back the narrowing this module owns so chip geometry
 *    reflects FullCalendar's current layout, then re-narrow the chips that
 *    overlap a badge from those fresh measurements.
 * 3. Roll back narrowing left behind in containers whose badge is gone.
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
    // narrowing — its more-link is FullCalendar's native dayGrid one.
    if (!root.querySelector(".fc-timeGridWeek-view")) {
        return;
    }

    // Re-clamp late-night chips first: the clamp shifts chips vertically,
    // and the narrowing pass below must measure the clamped layout.
    clampDayEndChips(root);

    const badges = Array.from(root.querySelectorAll(BADGE_SELECTOR));

    const containers = new Map();
    for (const badge of badges) {
        applyBadgePlacement(badge);
        const container = badge.parentElement;
        if (!container?.querySelectorAll) {
            continue;
        }
        if (!containers.has(container)) {
            containers.set(container, []);
        }
        containers.get(container).push(badge);
    }

    // Containers without a badge can no longer use their leftover narrowing.
    for (const harness of root.querySelectorAll(NARROWED_SELECTOR)) {
        if (!containers.has(harness.parentElement)) {
            restoreHarness(harness);
        }
    }

    for (const [container, containerBadges] of containers) {
        refreshBadgeContainer(container, containerBadges);
    }
}

/**
 * Recompute the chip narrowing of one container against its badges. Restores
 * first so every measurement is FullCalendar's own layout, then re-narrows
 * from the fresh geometry. A chip is narrowed at most once per refresh even
 * when several badges overlap it (badges sit in disjoint slot bands, so this
 * is a safety net, not an expected case).
 */
function refreshBadgeContainer(container, badges) {
    const entries = [];
    for (const chip of container.querySelectorAll(".fc-timegrid-event")) {
        const harness = chip.closest?.(".fc-timegrid-event-harness") ?? chip;
        entries.push({ harness, chip });
    }

    for (const { harness } of entries) {
        restoreHarness(harness);
    }

    const narrowed = new Set();
    for (const badge of badges) {
        const badgeRect = badge.getBoundingClientRect?.();
        if (!badgeRect) {
            continue;
        }

        for (const { harness, chip } of entries) {
            if (narrowed.has(harness)) {
                continue;
            }

            const rect = chip.getBoundingClientRect?.();
            if (!rect) {
                continue;
            }

            const overlapsBadge =
                rect.right > badgeRect.left + BADGE_GAP_PX &&
                rect.top < badgeRect.bottom - BADGE_GAP_PX &&
                rect.bottom > badgeRect.top + BADGE_GAP_PX;
            if (!overlapsBadge) {
                continue;
            }

            // FullCalendar positions the chip via its harness's `inset`
            // shorthand; narrowing the harness's inline `right` moves the
            // chip's right edge away from the badge.
            const base = harness.style?.right || "0px";
            if (base === "auto") {
                // Positioned by left+width: an inline `right` is ignored
                // (over-constrained), so narrowing cannot free space here.
                continue;
            }

            // Chips narrower than BADGE_CHIP_MIN_WIDTH are left alone — in
            // ultra-narrow columns the badge may partially overlap rather
            // than crush a chip.
            const shrink = Math.min(
                badgeRect.width + BADGE_GAP_PX,
                rect.width - BADGE_CHIP_MIN_WIDTH,
            );
            if (shrink <= 0) {
                continue;
            }

            const amount = Math.ceil(shrink);
            harness.style.right = `calc(${base} + ${amount}px)`;
            harness.dataset[NARROWED_BASE_ATTR] = base;
            narrowed.add(harness);
        }
    }
}

/**
 * Roll back one harness's narrowing to the inline `right` FullCalendar last
 * wrote. When FullCalendar rewrote the style attribute in place, our calc()
 * is already gone and the current inline style is FullCalendar's truth — only
 * the stale marker is dropped then.
 */
function restoreHarness(harness) {
    const base = harness.dataset?.[NARROWED_BASE_ATTR];
    if (base === undefined) {
        return;
    }

    if ((harness.style?.right ?? "").includes("calc(")) {
        if (base === "") {
            harness.style.removeProperty("right");
        } else {
            harness.style.right = base;
        }
    }

    delete harness.dataset[NARROWED_BASE_ATTR];
}

/**
 * Call refreshMoreOverlayBadges() whenever FullCalendar patches the calendar
 * DOM in place: it re-applies inline styles without re-running mount hooks,
 * and there is no moreLinkDidUpdate to hook into. Mutations are coalesced
 * into one requestAnimationFrame, and the observer is paused while the
 * refresh writes its own styles so the loop cannot feed back into itself.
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
        const harness = chip.closest?.(".fc-timegrid-event-harness") ?? chip;
        if (!harness.style) {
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
        harness.style.transform = "";

        const overflow =
            chip.getBoundingClientRect().bottom -
            frame.getBoundingClientRect().bottom;
        if (overflow > DAY_END_CLAMP_EPSILON_PX) {
            harness.style.transform = `translateY(-${Math.ceil(overflow)}px)`;
            clamped++;
        }
    }

    return clamped;
}
