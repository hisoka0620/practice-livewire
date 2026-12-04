import assert from "node:assert/strict";
import test from "node:test";
import {
    clampPopoverPosition,
    moreLinkDayKey,
} from "../../../resources/js/calendar/popover.js";

const rect = (left, top, width, height = 20) => ({ left, top, width, height });

test("resolves the more-link day from the event date or timegrid column", () => {
    assert.equal(moreLinkDayKey({ date: new Date(2026, 9, 1, 12) }), "2026-10-01");
    assert.equal(
        moreLinkDayKey({
            el: {
                closest: (selector) => {
                    assert.equal(selector, ".fc-timegrid-col");
                    return { getAttribute: () => "2026-10-03" };
                },
            },
        }),
        "2026-10-03",
    );
    assert.equal(moreLinkDayKey({}), null);
});

test("clamps a month popover inside the harness with the cell offset", () => {
    assert.deepEqual(
        clampPopoverPosition({
            popover: rect(0, 0, 120),
            parent: rect(0, 0, 400),
            anchor: rect(350, 90),
            isWeek: false,
        }),
        { left: 272, top: 88 },
    );
});

test("anchors a week popover at the badge top without the month offset", () => {
    assert.deepEqual(
        clampPopoverPosition({
            popover: rect(0, 0, 120),
            parent: rect(0, 0, 400),
            anchor: rect(30, 140),
            isWeek: true,
        }),
        { left: 30, top: 140 },
    );
});

test("never lets a popover start left of the harness", () => {
    assert.deepEqual(
        clampPopoverPosition({
            popover: rect(0, 0, 120),
            parent: rect(0, 0, 400),
            anchor: rect(-20, 50),
            isWeek: true,
        }),
        { left: 0, top: 50 },
    );
});
