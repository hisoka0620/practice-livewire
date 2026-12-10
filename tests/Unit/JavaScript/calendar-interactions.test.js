import assert from "node:assert/strict";
import test from "node:test";
import { createCalendarCallbacks } from "../../../resources/js/calendar/interactions.js";

function harness({ isMobile = false } = {}) {
    const dispatched = [];
    const calls = [];
    const selected = [];
    const host = {
        isMobile,
        _moreLinkAnchor: null,
        selectDay: (day) => selected.push(day),
        runWireAction: (promise, options) => calls.push([promise, options]),
    };
    const wire = {
        $dispatchTo: (...args) => dispatched.push(args),
        updateTaskDeadline: (...args) => {
            calls.push(args);
            return Promise.resolve(true);
        },
    };
    const callbacks = createCalendarCallbacks(wire, host);
    return { callbacks, dispatched, calls, selected, host, wire };
}

test("week clicks are owned by select, not dateClick", () => {
    const { callbacks, dispatched } = harness();
    callbacks.onDateClick({ view: { type: "timeGridWeek" }, date: new Date() });
    assert.deepEqual(dispatched, []);
});

test("mobile month clicks select the day for the daily list", () => {
    const { callbacks, dispatched, selected } = harness({ isMobile: true });
    callbacks.onDateClick({
        view: { type: "dayGridMonth" },
        date: new Date(2026, 9, 3, 12),
    });
    assert.deepEqual(selected, ["2026-10-03"]);
    assert.deepEqual(dispatched, []);
});

test("desktop month clicks create a task with the shared prefill rule", () => {
    const { callbacks, dispatched } = harness();
    callbacks.onDateClick({
        view: { type: "dayGridMonth" },
        date: new Date(2020, 0, 1, 12),
    });
    assert.deepEqual(dispatched, [
        [
            "task-modal",
            "open-task-modal",
            { taskId: null, prefillDeadline: "2020-01-01T08:00:00.000Z" },
        ],
    ]);
});

test("week drag selections anchor on the exclusive end", () => {
    const { callbacks, dispatched } = harness();
    let unselected = false;
    callbacks.onSelect({
        start: new Date(2026, 9, 1, 10),
        end: new Date(2026, 9, 1, 10, 30),
        view: { calendar: { unselect: () => (unselected = true) } },
    });
    assert.equal(unselected, true);
    assert.equal(dispatched[0][2].prefillDeadline, "2026-10-01T17:30:00.000Z");
});

test("an all-day drop keeps a date-only deadline", () => {
    const { callbacks, calls } = harness();
    let reverted = false;
    callbacks.onEventDrop({
        event: {
            id: "42",
            start: new Date(2026, 9, 3),
            extendedProps: { isAllDay: true },
        },
        revert: () => (reverted = true),
    });
    assert.deepEqual(calls[0], ["42", "2026-10-03", true]);
    assert.equal(reverted, false);
});

test("the clicked more link becomes the popover anchor", () => {
    const { callbacks, host } = harness();
    const el = { style: { top: "12px" } };
    callbacks.onMoreLinkClick({ el });
    assert.deepEqual(host._moreLinkAnchor, {
        date: null,
        el,
        top: "12px",
    });
});

test("touch event clicks open the action menu", () => {
    const opened = [];
    const host = { isMobile: false, openContextMenu: (...a) => opened.push(a) };
    const callbacks = createCalendarCallbacks({}, host);
    callbacks.onEventContextMenu({ clientX: 1 }, { id: "42" });
    assert.equal(opened.length, 1);
});
