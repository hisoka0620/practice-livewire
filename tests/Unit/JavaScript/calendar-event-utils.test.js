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
        allDay: true,
    };

    const result = processEventsByView([event], "timeGridWeek");

    assert.equal(result[0].start.toISOString(), event.start);
    assert.equal(result[0].allDay, false);
    assert.equal(result[0].end, null);
    assert.notEqual(result[0], event);
    assert.equal(event.start, "2026-10-01T15:30:00.000Z");
    assert.equal(event.end, "2026-10-01T16:30:00.000Z");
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
    assert.equal(el.style.height, "auto");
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
    assert.equal(positionMoreOverlayBadge({}), false);
});

// --- refreshMoreOverlayBadges (badge placement + chip narrowing) ---

function makeHarnessEl({ right = "0%", dataset = {} } = {}) {
    return {
        style: {
            right,
            removeProperty(name) {
                delete this[name];
            },
        },
        dataset,
    };
}

function makeChipEl({ left, width, top = 100, harness = makeHarnessEl() } = {}) {
    return {
        harness,
        closest(selector) {
            return selector === ".fc-timegrid-event-harness" ? harness : null;
        },
        getBoundingClientRect() {
            return {
                left,
                right: left + width,
                top,
                bottom: top + 22,
                width,
                height: 22,
            };
        },
    };
}

const BADGE_RECT = { left: 120, right: 148, top: 100, bottom: 122, width: 28, height: 22 };

function makeContainerEl(chips) {
    return {
        querySelectorAll(selector) {
            return selector === ".fc-timegrid-event" ? chips : [];
        },
    };
}

function makeBadgeEl({ container, badgeRect = BADGE_RECT } = {}) {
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
        closest(selector) {
            return selector === ".fc-timeGridWeek-view" ? this : null;
        },
        parentElement: container,
        getBoundingClientRect() {
            return badgeRect;
        },
    };
}

function makeRootEl({ weekView = true, badges = [], marked = [] } = {}) {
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
            if (selector === "[data-badge-original-right]") {
                return marked;
            }
            return [];
        },
    };
}

test("narrowing: frees chip space for the badge and records the original right", () => {
    const laneOne = makeChipEl({ left: 0, width: 74 });
    const laneTwo = makeChipEl({ left: 74, width: 74 });
    // A chip from a later collision cluster, below the badge's band
    const nextCluster = makeChipEl({ left: 74, width: 74, top: 130 });
    const badge = makeBadgeEl({
        container: makeContainerEl([laneOne, laneTwo, nextCluster]),
    });
    const root = makeRootEl({ badges: [badge] });

    refreshMoreOverlayBadges(root);

    // The chip under the badge (right lane) is narrowed; the left-lane chip
    // and the next cluster's chip keep their harness positioning
    assert.equal(laneTwo.harness.style.right, "calc(0% + 30px)");
    assert.equal(laneTwo.harness.dataset.badgeOriginalRight, "0%");
    assert.equal(laneOne.harness.style.right, "0%");
    assert.equal(nextCluster.harness.style.right, "0%");
    // The badge placement is re-asserted as part of the refresh
    assert.equal(badge.style.position, "absolute");
    assert.equal(badge.style.bottom, undefined);
});

test("narrowing: recomputes a stale narrowing when the badge grows", () => {
    // FullCalendar patched the harness in place: the previous narrowing is
    // still present but was computed against a smaller badge
    const laneTwo = makeChipEl({
        left: 74,
        width: 74,
        harness: makeHarnessEl({
            right: "calc(0% + 30px)",
            dataset: { badgeOriginalRight: "0%" },
        }),
    });
    const badge = makeBadgeEl({
        container: makeContainerEl([laneTwo]),
        badgeRect: { left: 120, right: 168, top: 100, bottom: 122, width: 48, height: 22 },
    });
    const root = makeRootEl({ badges: [badge] });

    refreshMoreOverlayBadges(root);

    // The narrowed amount is recomputed from the fresh badge, not kept
    assert.equal(laneTwo.harness.style.right, "calc(0% + 46px)");
    assert.equal(laneTwo.harness.dataset.badgeOriginalRight, "0%");
});

test("narrowing: rolls back a chip the badge no longer overlaps", () => {
    const laneTwo = makeChipEl({
        left: 74,
        width: 74,
        harness: makeHarnessEl({
            right: "calc(0% + 30px)",
            dataset: { badgeOriginalRight: "0%" },
        }),
    });
    // The badge moved to a later collision cluster, below the chip's band
    const badge = makeBadgeEl({
        container: makeContainerEl([laneTwo]),
        badgeRect: { left: 120, right: 148, top: 200, bottom: 222, width: 28, height: 22 },
    });
    const root = makeRootEl({ badges: [badge] });

    refreshMoreOverlayBadges(root);

    assert.equal(laneTwo.harness.style.right, "0%");
    assert.equal(laneTwo.harness.dataset.badgeOriginalRight, undefined);
});

test("narrowing: rolls back narrowing left behind by a removed badge", () => {
    const orphan = makeHarnessEl({
        right: "calc(0% + 30px)",
        dataset: { badgeOriginalRight: "0%" },
    });
    const root = makeRootEl({ badges: [], marked: [orphan] });

    refreshMoreOverlayBadges(root);

    assert.equal(orphan.style.right, "0%");
    assert.equal(orphan.dataset.badgeOriginalRight, undefined);
});

test("narrowing: re-narrows from FullCalendar's styles after it wiped the calc", () => {
    // FullCalendar rewrote the harness style attribute in place: the calc()
    // is gone but the marker from the previous refresh is still attached
    const laneTwo = makeChipEl({
        left: 74,
        width: 74,
        harness: makeHarnessEl({
            right: "0%",
            dataset: { badgeOriginalRight: "50%" },
        }),
    });
    const badge = makeBadgeEl({ container: makeContainerEl([laneTwo]) });
    const root = makeRootEl({ badges: [badge] });

    refreshMoreOverlayBadges(root);

    // The base comes from FullCalendar's current inline right, not the stale marker
    assert.equal(laneTwo.harness.style.right, "calc(0% + 30px)");
    assert.equal(laneTwo.harness.dataset.badgeOriginalRight, "0%");
});

test("narrowing: caps the chip shrink so narrow chips stay readable", () => {
    const narrowChip = makeChipEl({ left: 108, width: 40 });
    const badge = makeBadgeEl({ container: makeContainerEl([narrowChip]) });
    const root = makeRootEl({ badges: [badge] });

    refreshMoreOverlayBadges(root);

    // min(badge width + gap = 30, chip width - min width = 12)
    assert.equal(narrowChip.harness.style.right, "calc(0% + 12px)");
});

test("narrowing: leaves ultra-narrow chips alone so the badge only partially overlaps", () => {
    const tinyChip = makeChipEl({ left: 120, width: 24 });
    const badge = makeBadgeEl({ container: makeContainerEl([tinyChip]) });
    const root = makeRootEl({ badges: [badge] });

    refreshMoreOverlayBadges(root);

    // chip width - min width = -4: crushing the chip is worse than overlapping
    assert.equal(tinyChip.harness.style.right, "0%");
    assert.equal(tinyChip.harness.dataset.badgeOriginalRight, undefined);
});

test("narrowing: narrows a chip at most once when several badges overlap it", () => {
    const chip = makeChipEl({ left: 74, width: 74 });
    const container = makeContainerEl([chip]);
    const badgeA = makeBadgeEl({ container });
    const badgeB = makeBadgeEl({
        container,
        badgeRect: { left: 120, right: 158, top: 100, bottom: 122, width: 38, height: 22 },
    });
    const root = makeRootEl({ badges: [badgeA, badgeB] });

    refreshMoreOverlayBadges(root);

    // The first badge wins; the second must not stack another narrowing
    assert.equal(chip.harness.style.right, "calc(0% + 30px)");
});

test("narrowing: does nothing outside the week view", () => {
    const harness = makeHarnessEl({
        right: "calc(0% + 30px)",
        dataset: { badgeOriginalRight: "0%" },
    });
    const root = makeRootEl({ weekView: false, marked: [harness] });

    refreshMoreOverlayBadges(root);

    assert.equal(harness.style.right, "calc(0% + 30px)");
    assert.equal(harness.dataset.badgeOriginalRight, "0%");
});

// --- observeMoreOverlayBadges ---

test("returns null when MutationObserver is unavailable (Node tests)", () => {
    assert.equal(observeMoreOverlayBadges({}), null);
    assert.equal(observeMoreOverlayBadges(null), null);
});

// --- clampDayEndChips (day-boundary chip clamp) ---

// Real DOM anchors the chip's day frame via chip.closest(), and the harness
// (when one exists) via the same closest(".fc-timegrid-event-harness") call
// the clamp uses.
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
            return selector === ".fc-timegrid-event-harness"
                ? harness
                : selector === ".fc-timegrid-col-frame"
                  ? frame
                  : null;
        },
        getBoundingClientRect: () => ({ bottom: chipBottom }),
    };
    return { chip, harness, frame };
}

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
    assert.equal(clampDayEndChips({}), 0);
});
