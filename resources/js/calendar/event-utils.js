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
 * `top`/`bottom` styles that stretch it across the full height of the hidden
 * events' time range, covering the side-by-side event chips. This function
 * keeps the inline `top` — it anchors the badge to the start of its own
 * collision slot, so separate collision clusters in the same day each keep
 * their own badge — and clears `bottom` so the badge shrinks to its content
 * height. The badge then sits at the right edge of the chip row, and the
 * chips that would sit under it are narrowed to free that space.
 *
 * Sharing the chip row keeps the badge inside the hour band it belongs to:
 * a badge pushed below the chips would spill past the next hour grid line
 * whenever the deadline is not aligned to the hour (e.g. 11:30), because the
 * chips already fill the top 22px of the ~50px band.
 *
 * calendar.css defeats a re-applied inline `bottom` with
 * `bottom: auto !important`, because this mount-only hook does not re-run
 * when FullCalendar patches an existing link's inline styles in place.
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

    // Keep FullCalendar's inline `top` (the collision slot anchor); only the
    // `bottom` stretch is removed here. See the CSS guard note in
    // calendar.css for the in-place patch case.
    el.style.removeProperty("bottom");

    // Share the chip row: same top as the chips, right-aligned. The app is
    // LTR-only; `left: auto` also defeats FullCalendar's RTL `left: 0` rule.
    el.style.position = "absolute";
    el.style.right = "0";
    el.style.left = "auto";
    el.style.height = "auto";
    el.style.width = "auto";

    reserveBadgeSpaceInChipRow(el);

    return true;
}

// Horizontal breathing room between the badge and the narrowed chip, and the
// minimum width a chip keeps so its title stays readable.
const BADGE_GAP_PX = 2;
const BADGE_CHIP_MIN_WIDTH = 28;

/**
 * Narrow the chips that would sit under the badge so it has room at the right
 * edge of the chip row. Chips are positioned by their harness's `inset`
 * shorthand, so the space is freed by widening the harness's inline `right`.
 * Chips narrower than BADGE_CHIP_MIN_WIDTH are left alone — in ultra-narrow
 * columns the badge may partially overlap rather than crush a chip.
 */
function reserveBadgeSpaceInChipRow(el) {
    const container = el.parentElement;
    const badgeRect = el.getBoundingClientRect?.();
    if (!container?.querySelectorAll || !badgeRect) {
        return;
    }

    for (const chip of container.querySelectorAll(".fc-timegrid-event")) {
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
        // shorthand; narrowing the harness's inline `right` moves the chip's
        // right edge away from the badge.
        const harness = chip.closest?.(".fc-timegrid-event-harness") ?? chip;
        const currentRight = harness.style?.right ?? "";
        if (currentRight.includes("calc(")) {
            continue; // already narrowed by an earlier mount of this badge
        }

        const shrink = Math.min(
            badgeRect.width + BADGE_GAP_PX,
            rect.width - BADGE_CHIP_MIN_WIDTH,
        );
        if (shrink <= 0) {
            continue;
        }

        harness.style.right = `calc(${currentRight || "0px"} + ${Math.ceil(shrink)}px)`;
    }
}
