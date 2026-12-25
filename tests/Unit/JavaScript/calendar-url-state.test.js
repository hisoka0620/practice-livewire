import assert from "node:assert/strict";
import test from "node:test";
import {
    buildCalendarSearch,
    calendarUrlState,
    formatDateParam,
    hasCalendarFilter,
    parseDateParam,
    rangeContainsDay,
    viewFromParam,
    viewToParam,
} from "../../../resources/js/calendar/url-state.js";

assert.equal(
    Intl.DateTimeFormat().resolvedOptions().timeZone,
    "America/Los_Angeles",
    "calendar URL state tests require TZ=America/Los_Angeles",
);

test("detects active calendar filters", () => {
    assert.equal(hasCalendarFilter(undefined), false);
    assert.equal(hasCalendarFilter(null), false);
    assert.equal(hasCalendarFilter({}), false);
    assert.equal(hasCalendarFilter({ priority: "", taskStatus: "" }), false);
    assert.equal(hasCalendarFilter({ priority: "high" }), true);
    assert.equal(hasCalendarFilter({ taskStatus: "overdue" }), true);
});

test("maps FullCalendar view types to the view parameter", () => {
    assert.equal(viewToParam("dayGridMonth"), "month");
    assert.equal(viewToParam("timeGridWeek"), "week");

    assert.equal(viewFromParam("week"), "timeGridWeek");
    assert.equal(viewFromParam("month"), "dayGridMonth");
    assert.equal(viewFromParam("list"), "dayGridMonth");
    assert.equal(viewFromParam(null), "dayGridMonth");
});

test("parses only real local dates from the date parameter", () => {
    const date = parseDateParam("2026-11-22");

    assert.equal(date?.getFullYear(), 2026);
    assert.equal(date?.getMonth(), 10);
    assert.equal(date?.getDate(), 22);

    assert.equal(parseDateParam("2026-02-30"), null);
    assert.equal(parseDateParam("2026-13-01"), null);
    assert.equal(parseDateParam("tomorrow"), null);
    assert.equal(parseDateParam("2026-11-22T00:00:00Z"), null);
    assert.equal(parseDateParam(null), null);
});

test("formats the first day of the displayed range in local time", () => {
    assert.equal(formatDateParam(new Date(2026, 10, 1)), "2026-11-01");
    assert.equal(formatDateParam(new Date(2026, 10, 22)), "2026-11-22");
});

test("detects whether the displayed range contains a day", () => {
    const today = new Date(2026, 10, 22);

    assert.equal(rangeContainsDay("dayGridMonth", new Date(2026, 10, 1), today), true);
    assert.equal(rangeContainsDay("dayGridMonth", new Date(2026, 11, 1), today), false);

    // Sunday Nov 22 2026 through Saturday Nov 28
    assert.equal(rangeContainsDay("timeGridWeek", new Date(2026, 10, 22), today), true);
    assert.equal(rangeContainsDay("timeGridWeek", new Date(2026, 10, 15), today), false);
});

test("omits the view for month and the date when today is visible", () => {
    const today = new Date(2026, 10, 22);

    assert.deepEqual(
        calendarUrlState("dayGridMonth", new Date(2026, 10, 1), today),
        { view: null, date: null },
    );
    assert.deepEqual(
        calendarUrlState("dayGridMonth", new Date(2026, 11, 1), today),
        { view: null, date: "2026-12-01" },
    );
    assert.deepEqual(
        calendarUrlState("timeGridWeek", new Date(2026, 10, 22), today),
        { view: "week", date: null },
    );
    assert.deepEqual(
        calendarUrlState("timeGridWeek", new Date(2026, 10, 29), today),
        { view: "week", date: "2026-11-29" },
    );
});

test("keeps unrelated query parameters when applying calendar state", () => {
    assert.equal(
        buildCalendarSearch("?priority=high&status=todo&view=week&date=2026-11-01", {
            view: null,
            date: null,
        }),
        "priority=high&status=todo",
    );

    assert.equal(
        buildCalendarSearch("?priority=high", {
            view: "week",
            date: "2026-11-29",
        }),
        "priority=high&view=week&date=2026-11-29",
    );
});
