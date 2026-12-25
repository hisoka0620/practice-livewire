import assert from "node:assert/strict";
import test from "node:test";
import {
    openCreateForSelectedDay,
    prefillDeadlineForDay,
    selectDay,
} from "../../../resources/js/calendar/daily-list-state.js";

assert.equal(
    Intl.DateTimeFormat().resolvedOptions().timeZone,
    "America/Los_Angeles",
    "daily-list state tests require TZ=America/Los_Angeles",
);

test("past days anchor the prefill at midnight", () => {
    assert.equal(
        prefillDeadlineForDay(
            new Date(2020, 0, 1),
            new Date(2026, 9, 1, 15, 30),
        ),
        "2020-01-01T08:00:00.000Z",
    );
});

test("present and future days keep the current time", () => {
    assert.equal(
        prefillDeadlineForDay(
            new Date(2026, 9, 3),
            new Date(2026, 9, 1, 15, 30),
        ),
        "2026-10-03T22:30:00.000Z",
    );
});

test("rejects invalid selected days without changing state", () => {
    const host = { selectedDay: null };
    selectDay(host, "2026-02-30");
    assert.equal(host.selectedDay, null);
});

test("the empty-state add action uses the same prefill rule", () => {
    const dispatched = [];
    const host = { selectedDay: "2020-01-01" };
    const wire = {
        $dispatchTo: (...args) => dispatched.push(args),
    };
    openCreateForSelectedDay(host, wire, new Date(2026, 9, 1, 15, 30));

    assert.deepEqual(dispatched, [
        [
            "task-modal",
            "open-task-modal",
            { taskId: null, prefillDeadline: "2020-01-01T08:00:00.000Z" },
        ],
    ]);
});
