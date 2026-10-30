import assert from "node:assert/strict";
import test from "node:test";
import { processEventsByView, positionMoreOverlayBadge } from "../../../resources/js/calendar/event-utils.js";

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

// --- positionMoreOverlayBadge ---

function makeChipEl({ left, width, top = 100, harnessRight = "0%" }) {
    const harness = { style: { right: harnessRight } };
    return {
        harness,
        style: {},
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

function makeStubEl({
    viewClass = ".fc-timeGridWeek-view",
    inlineTop = "575px",
    inlineBottom = "574px",
    chips = [],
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
            querySelectorAll(selector) {
                return selector === ".fc-timegrid-event" ? chips : [];
            },
        },
        getBoundingClientRect() {
            return badgeRect;
        },
    };

    return el;
}

test("repositions week view more-link as a chip-row badge and frees chip space", () => {
    // FullCalendar's inline top is the collision-slot offset in px from the
    // day column's event container; the badge must keep it as its anchor
    const laneOne = makeChipEl({ left: 0, width: 74 });
    const laneTwo = makeChipEl({ left: 74, width: 74 });
    // A chip from a later collision cluster, below the badge's band
    const nextCluster = makeChipEl({ left: 74, width: 74, top: 130 });
    const el = makeStubEl({ inlineTop: "575px", inlineBottom: "573px", chips: [laneOne, laneTwo, nextCluster] });

    const result = positionMoreOverlayBadge(el);

    assert.equal(result, true);
    assert.equal(el.style.position, "absolute");
    assert.equal(el.style.top, "575px");
    assert.equal(el.style.bottom, undefined);
    assert.equal(el.style.right, "0");
    assert.equal(el.style.left, "auto");
    assert.equal(el.style.height, "auto");
    assert.equal(el.style.width, "auto");
    // The chip under the badge (right lane) is narrowed; the left-lane chip
    // and the next cluster's chip keep their harness positioning
    assert.equal(laneTwo.harness.style.right, "calc(0% + 30px)");
    assert.equal(laneOne.harness.style.right, "0%");
    assert.equal(nextCluster.harness.style.right, "0%");
});

test("skips chips already narrowed by an earlier badge mount", () => {
    const laneTwo = makeChipEl({ left: 74, width: 74, harnessRight: "calc(0% + 30px)" });
    const el = makeStubEl({ chips: [laneTwo] });

    positionMoreOverlayBadge(el);

    assert.equal(laneTwo.harness.style.right, "calc(0% + 30px)");
});

test("caps the chip shrink so narrow chips stay readable", () => {
    const narrowChip = makeChipEl({ left: 108, width: 40 });
    const el = makeStubEl({ chips: [narrowChip] });

    positionMoreOverlayBadge(el);

    // min(badge width + gap = 30, chip width - min width = 12)
    assert.equal(narrowChip.harness.style.right, "calc(0% + 12px)");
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
