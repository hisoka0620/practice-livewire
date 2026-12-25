import assert from "node:assert/strict";
import test from "node:test";
import {
    clampDayEndChips,
    observeMoreOverlayBadges,
    positionMoreOverlayBadge,
    processEventsByView,
    refreshMoreOverlayBadges,
} from "../../../resources/js/calendar/event-utils.js";

test("converts month events to all-day events without mutating input", () => {
    const event = {
        id: "1",
        start: "2026-10-01T15:30:00.000Z",
        end: "2026-10-01T16:30:00.000Z",
        allDay: false,
    };

    const result = processEventsByView([event], "dayGridMonth");

    assert.deepEqual(result[0], {
        ...event,
        allDay: true,
        end: null,
    });
    assert.equal(typeof result[0].start, "string");
    assert.notEqual(result[0], event);
    assert.equal(event.end, "2026-10-01T16:30:00.000Z");
    assert.equal(event.allDay, false);
});

test("converts weekly event starts to Dates without mutating input", () => {
    const event = {
        id: "1",
        start: "2026-10-01T15:30:00.000Z",
        end: "2026-10-01T16:30:00.000Z",
        allDay: false,
    };

    const result = processEventsByView([event], "timeGridWeek");

    assert.equal(result[0].start.toISOString(), event.start);
    assert.equal(result[0].allDay, false);
    assert.equal(result[0].end, null);
    assert.notEqual(result[0], event);
    assert.equal(event.start, "2026-10-01T15:30:00.000Z");
    assert.equal(event.end, "2026-10-01T16:30:00.000Z");
    assert.equal(event.allDay, false);
});

test("keeps all-day tasks in the all-day slot in the week view", () => {
    const event = {
        id: "1",
        start: "2026-10-01",
        allDay: true,
    };

    const result = processEventsByView([event], "timeGridWeek");

    // Date-only starts stay strings so FullCalendar reads the calendar date
    // in the viewer's time zone instead of shifting it via UTC midnight.
    assert.equal(result[0].start, "2026-10-01");
    assert.equal(result[0].allDay, true);
    assert.equal(result[0].end, null);
    assert.notEqual(result[0], event);
    assert.equal(event.start, "2026-10-01");
    assert.equal(event.allDay, true);
});

test("leaves events unchanged for an unknown view", () => {
    const event = { id: "1", start: "2026-10-01" };
    const events = [event];

    const result = processEventsByView(events, "listWeek");

    assert.notEqual(result, events);
    assert.equal(result[0], event);
});

test("returns an empty event array unchanged", () => {
    const events = [];

    assert.equal(processEventsByView(events, "dayGridMonth"), events);
});

test("leaves weekly events without a start unchanged", () => {
    const event = { id: "1", allDay: true };

    const result = processEventsByView([event], "timeGridWeek");

    assert.equal(result[0], event);
});

// --- positionMoreOverlayBadge (badge placement only) ---

/** @returns {any} */
function makeStubEl({
    viewClass = ".fc-timeGridWeek-view",
    inlineTop = "575px",
    inlineBottom = "574px",
    // Badge sits at the chip row's right edge: 28px wide, same band as chips
    badgeRect = { left: 120, right: 148, top: 100, bottom: 122, width: 28, height: 22 },
} = {}) {
    const style = {
        top: inlineTop,
        bottom: inlineBottom,
        position: "",
        right: "",
        left: "",
        height: "",
        width: "",
    };

    const el = {
        style: new Proxy(style, {
            get(target, prop) {
                if (prop === "removeProperty") {
                    return (name) => {
                        if (name in target) delete target[name];
                    };
                }
                return target[prop];
            },
            set(target, prop, value) {
                target[prop] = value;
                return true;
            },
        }),
        closest(selector) {
            if (viewClass && selector === viewClass) return this;
            if (!viewClass && selector === ".fc-timeGridWeek-view") return null;
            return null;
        },
        parentElement: {
            querySelectorAll() {
                return [];
            },
        },
        getBoundingClientRect() {
            return badgeRect;
        },
    };

    return el;
}

test("repositions week view more-link as a chip-row badge", () => {
    // FullCalendar's inline top is the collision-slot offset in px from the
    // day column's event container; the badge must keep it as its anchor
    const el = makeStubEl({ inlineTop: "575px", inlineBottom: "573px" });

    const result = positionMoreOverlayBadge(el);

    assert.equal(result, true);
    assert.equal(el.style.position, "absolute");
    assert.equal(el.style.top, "575px");
    assert.equal(el.style.bottom, undefined);
    assert.equal(el.style.right, "0");
    assert.equal(el.style.left, "auto");
    // The badge height is CSS-owned (22px chip row in calendar.css): the JS
    // must not write an inline height that would beat that rule
    assert.equal(el.style.height, "");
    assert.equal(el.style.width, "auto");
});

test("does nothing for month view more-link (no fc-timeGridWeek-view ancestor)", () => {
    const el = makeStubEl({ viewClass: null, inlineTop: "10px", inlineBottom: "20px" });
    const result = positionMoreOverlayBadge(el);

    assert.equal(result, false);
    assert.equal(el.style.top, "10px");
    assert.equal(el.style.bottom, "20px");
    assert.equal(el.style.position, "");
});

test("does nothing for null or non-DOM element", () => {
    assert.equal(positionMoreOverlayBadge(null), false);
    assert.equal(positionMoreOverlayBadge(undefined), false);
    assert.equal(positionMoreOverlayBadge(/** @type {any} */ ({})), false);
});

// --- refreshMoreOverlayBadges (badge placement re-assert + clamp trigger) ---

function makeBadgeEl() {
    return {
        style: {
            top: "575px",
            bottom: "574px",
            position: "",
            right: "",
            left: "",
            height: "",
            width: "",
            removeProperty(name) {
                delete this[name];
            },
        },
    };
}

/** @returns {any} */
function makeBadgeRoot({ weekView = true, badges = [], chips = [] } = {}) {
    return {
        querySelector(selector) {
            return weekView && selector === ".fc-timeGridWeek-view"
                ? { view: true }
                : null;
        },
        querySelectorAll(selector) {
            if (
                selector ===
                ".fc-timeGridWeek-view .fc-timegrid-more-link.fc-more-link"
            ) {
                return badges;
            }
            if (selector === ".fc-timeGridWeek-view .fc-timegrid-event") {
                return chips.map(({ chip }) => chip);
            }
            return [];
        },
    };
}

test("refresh: re-asserts every badge's inline overlay placement", () => {
    const badge = makeBadgeEl();
    const root = makeBadgeRoot({ badges: [badge] });

    refreshMoreOverlayBadges(root);

    // The badge overlays the row's right-hand chip at the right edge: the
    // inline `bottom` stretch FullCalendar wrote must go, the placement is
    // re-asserted, and no chip geometry is touched (half/half lanes stay)
    assert.equal(badge.style.position, "absolute");
    assert.equal(badge.style.top, "575px");
    assert.equal(badge.style.bottom, undefined);
    assert.equal(badge.style.right, "0");
    assert.equal(badge.style.left, "auto");
    assert.equal(badge.style.height, "");
    assert.equal(badge.style.width, "auto");
});

test("refresh: runs the day-end chip clamp as part of the pass", () => {
    const { chip, harness } = makeClampChip({
        chipBottom: 1015,
        frameBottom: 1000,
    });
    const root = makeBadgeRoot({ chips: [{ chip }] });

    refreshMoreOverlayBadges(root);

    assert.equal(harness.style.transform, "translateY(-15px)");
});

test("refresh: does nothing outside the week view", () => {
    const badge = makeBadgeEl();
    const { chip, harness } = makeClampChip({
        chipBottom: 1015,
        frameBottom: 1000,
    });
    const root = makeBadgeRoot({
        weekView: false,
        badges: [badge],
        chips: [{ chip }],
    });

    refreshMoreOverlayBadges(root);

    // Month view keeps FullCalendar's native more-link untouched, and the
    // day-grid chips never need a day-end transform
    assert.equal(badge.style.position, "");
    assert.equal(badge.style.bottom, "574px");
    assert.equal(harness.style.transform, undefined);
});

// --- clampDayEndChips (day-boundary chip clamp) ---

// Real DOM anchors the chip's day frame via chip.closest(), and the harness
// (when one exists) via the same closest(".fc-timegrid-event-harness") call
// the clamp uses.
/**
 * @param {{chipBottom?: number, frameBottom?: number, staleTransform?: string}} [options]
 * @returns {any}
 */
function makeClampChip({
    chipBottom,
    frameBottom,
    staleTransform = undefined,
} = {}) {
    const frame = {
        getBoundingClientRect: () => ({ bottom: frameBottom }),
    };
    const harness = {
        style: {},
        closest(selector) {
            return selector === ".fc-timegrid-col-frame" ? frame : null;
        },
    };
    if (staleTransform !== undefined) {
        harness.style.transform = staleTransform;
    }
    const chip = {
        closest(selector) {
            if (selector === ".fc-timegrid-event-harness") {
                return harness;
            }

            if (selector === ".fc-timegrid-col-frame") {
                return frame;
            }

            return null;
        },
        getBoundingClientRect: () => ({ bottom: chipBottom }),
    };
    return { chip, harness, frame };
}

/** @returns {any} */
function makeClampRoot(chips) {
    return {
        querySelectorAll(selector) {
            return selector === ".fc-timeGridWeek-view .fc-timegrid-event"
                ? chips.map(({ chip }) => chip)
                : [];
        },
    };
}

// Real DOM regression guard: the harness's offsetParent (.fc-timegrid-col-events)
// is a zero-height wrapper, so the day end must come from the chip's
// .fc-timegrid-col-frame instead — measuring against the wrapper used to
// translateY(-everything) and hide every week-view chip.
test("clamp: pulls up a chip overflowing past the day's bottom boundary", () => {
    const { chip, harness } = makeClampChip({
        chipBottom: 1015,
        frameBottom: 1000,
    });
    const root = makeClampRoot([{ chip }]);

    const clamped = clampDayEndChips(root);

    assert.equal(clamped, 1);
    assert.equal(harness.style.transform, "translateY(-15px)");
});

test("clamp: rounds the shift up to whole pixels", () => {
    const { chip, harness } = makeClampChip({
        chipBottom: 1015.2,
        frameBottom: 1000,
    });

    const clamped = clampDayEndChips(makeClampRoot([{ chip }]));

    assert.equal(clamped, 1);
    assert.equal(harness.style.transform, "translateY(-16px)");
});

test("clamp: leaves chips fully inside the day boundary alone", () => {
    const { chip, harness } = makeClampChip({
        chipBottom: 990,
        frameBottom: 1000,
    });

    const clamped = clampDayEndChips(makeClampRoot([{ chip }]));

    assert.equal(clamped, 0);
    assert.equal(harness.style.transform, "");
});

test("clamp: ignores a sub-pixel overflow", () => {
    const { chip, harness } = makeClampChip({
        chipBottom: 1000.4,
        frameBottom: 1000,
    });

    const clamped = clampDayEndChips(makeClampRoot([{ chip }]));

    assert.equal(clamped, 0);
    assert.equal(harness.style.transform, "");
});

test("clamp: drops the stale clamp once the chip is back inside the day", () => {
    const { chip, harness } = makeClampChip({
        chipBottom: 990,
        frameBottom: 1000,
        staleTransform: "translateY(-15px)",
    });

    const clamped = clampDayEndChips(makeClampRoot([{ chip }]));

    assert.equal(clamped, 0);
    assert.equal(harness.style.transform, "");
});

test("clamp: skips chips outside a day column frame", () => {
    const harness = {
        style: {},
        closest() {
            return null;
        },
    };
    const chip = {
        closest(selector) {
            return selector === ".fc-timegrid-event-harness" ? harness : null;
        },
        getBoundingClientRect: () => ({ bottom: 1015 }),
    };

    const clamped = clampDayEndChips(makeClampRoot([{ chip }]));

    assert.equal(clamped, 0);
    assert.equal(harness.style.transform, undefined);
});

test("clamp: returns 0 for null or non-DOM roots", () => {
    assert.equal(clampDayEndChips(null), 0);
    assert.equal(clampDayEndChips(undefined), 0);
    assert.equal(clampDayEndChips(/** @type {any} */ ({})), 0);
});

// --- observeMoreOverlayBadges ---

test("returns null when MutationObserver is unavailable (Node tests)", () => {
    assert.equal(observeMoreOverlayBadges(/** @type {any} */ ({})), null);
    assert.equal(observeMoreOverlayBadges(null), null);
});
