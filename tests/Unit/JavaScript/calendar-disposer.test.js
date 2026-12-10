import assert from "node:assert/strict";
import test from "node:test";
import { resetCalendarBindings } from "../../../resources/js/calendar/disposer.js";

function fakeHost() {
    const calls = [];
    return {
        calls,
        removeCalendarMouseDownListener: () => calls.push("mousedown"),
        removeCalendarDayClickListener: () => calls.push("click"),
        _popoverRepositionTimer: null,
        _moreBadgeObserver: {
            disconnect: () => calls.push("observer"),
        },
    };
}

test("releases every DOM binding before a FullCalendar re-init", () => {
    const host = fakeHost();
    host._popoverRepositionTimer = setTimeout(() => {}, 1000);

    resetCalendarBindings(host);

    assert.deepEqual(host.calls, ["mousedown", "click", "observer"]);
    assert.equal(host._popoverRepositionTimer, null);
    assert.equal(host._moreBadgeObserver, null);
});

test("is safe when nothing is bound", () => {
    const host = fakeHost();
    host._moreBadgeObserver = null;

    resetCalendarBindings(host);

    assert.deepEqual(host.calls, ["mousedown", "click"]);
});
