import assert from "node:assert/strict";
import test from "node:test";
import {
    combineDateAndTime,
    combineMonthClickDeadline,
    formatEventTimeParts,
    formatForServer,
    formatTooltipDeadline,
    readStoredCurrentStart,
    resolveNewDeadline,
    resolveSelectionDeadline,
    resolveWeekScrollTime,
    storeCurrentStart,
} from "../../../resources/js/calendar/date-utils.js";

assert.equal(
    Intl.DateTimeFormat().resolvedOptions().timeZone,
    "America/Los_Angeles",
    "calendar date utility tests require TZ=America/Los_Angeles",
);

test("formats a UTC ISO instant in the supplied timezone", () => {
    const instant = "2026-10-01T15:30:00.000Z";

    assert.deepEqual(formatEventTimeParts(instant, "America/Los_Angeles"), {
        value: "8:30",
        meridiem: "AM",
    });
    assert.equal(
        formatTooltipDeadline(instant, "America/Los_Angeles"),
        "Thu, Oct 1, 2026, 8:30 AM",
    );
    assert.deepEqual(formatEventTimeParts(null, "America/Los_Angeles"), {
        value: "",
        meridiem: "",
    });
    assert.equal(formatTooltipDeadline(null, "America/Los_Angeles"), "none");
});

test("formats server values as UTC ISO strings", () => {
    assert.equal(
        formatForServer(new Date("2026-10-01T08:30:00-07:00")),
        "2026-10-01T15:30:00.000Z",
    );
});

test("combines a local date with a local time", () => {
    const datePart = new Date(2026, 9, 3);
    const timePart = new Date(2026, 9, 1, 23, 30, 45);

    assert.equal(
        combineDateAndTime(datePart, timePart).toISOString(),
        "2026-10-04T06:30:45.000Z",
    );
    assert.equal(
        combineDateAndTime(datePart, null).toISOString(),
        "2026-10-03T07:00:00.000Z",
    );
});

test("preserves native local Date behavior at DST boundaries", () => {
    const springDate = new Date(2026, 2, 8);
    const springTime = new Date(2026, 2, 7, 2, 30);
    const fallDate = new Date(2026, 10, 1);
    const fallTime = new Date(2026, 9, 31, 1, 30);

    assert.equal(
        combineDateAndTime(springDate, springTime).toISOString(),
        "2026-03-08T10:30:00.000Z",
    );
    assert.equal(
        combineDateAndTime(fallDate, fallTime).toISOString(),
        "2026-11-01T08:30:00.000Z",
    );
});

test("anchors month day clicks at midnight for past dates", () => {
    // Oct 3 2026 (pinned LA tz): Oct 1 is past → 0:00, Oct 3 is today → the
    // current clock time, Oct 5 is future → the current clock time. This is
    // the shared prefill rule of the desktop date click and the mobile daily
    // list's "Add task" shortcut.
    const clicked = new Date(2026, 9, 1);
    const now = new Date(2026, 9, 3, 12, 30);

    assert.equal(
        combineMonthClickDeadline(clicked, now).toISOString(),
        "2026-10-01T07:00:00.000Z",
    );
    assert.equal(
        combineMonthClickDeadline(new Date(2026, 9, 3), now).toISOString(),
        "2026-10-03T19:30:00.000Z",
    );
    assert.equal(
        combineMonthClickDeadline(new Date(2026, 9, 5), now).toISOString(),
        "2026-10-05T19:30:00.000Z",
    );
});

test("resolves monthly drops by retaining the original local time", () => {
    const start = new Date(2026, 9, 3);
    const deadline = resolveNewDeadline({
        view: { type: "dayGridMonth" },
        event: { start },
        oldEvent: {
            extendedProps: { deadline: "2026-10-01T06:30:00.000Z" },
        },
    });

    assert.equal(deadline.toISOString(), "2026-10-04T06:30:00.000Z");
});

test("resolves timed drops to the FullCalendar event start", () => {
    const start = new Date("2026-10-04T16:30:00.000Z");

    assert.equal(
        resolveNewDeadline({
            view: { type: "timeGridWeek" },
            event: { start },
        }),
        start,
    );
});

test("anchors click-like week selections on the selection start", () => {
    // 10:00 PDT; a click selects exactly one snap unit (start → start + 5 min)
    const start = new Date("2026-10-04T17:00:00.000Z");
    const end = new Date(start.getTime() + 5 * 60 * 1000);

    const deadline = resolveSelectionDeadline(start, end, 5 * 60 * 1000);

    assert.equal(deadline.getTime(), start.getTime());
    // A fresh copy: the caller's info.start must stay untouched
    assert.notEqual(deadline, start);
});

test("anchors dragged week selections on the exclusive selection end", () => {
    // Drag 10:00 → 10:30 PDT means "due by 10:30"
    const start = new Date("2026-10-04T17:00:00.000Z");
    const end = new Date(start.getTime() + 30 * 60 * 1000);

    assert.equal(
        resolveSelectionDeadline(start, end, 5 * 60 * 1000).getTime(),
        end.getTime(),
    );
});

test("rejects unusable week selections and snap units", () => {
    const start = new Date("2026-10-04T17:00:00.000Z");
    const end = new Date(start.getTime() + 30 * 60 * 1000);

    assert.equal(resolveSelectionDeadline(null, end, 5 * 60 * 1000), null);
    assert.equal(resolveSelectionDeadline(start, null, 5 * 60 * 1000), null);
    assert.equal(resolveSelectionDeadline(start, end, 0), null);
    assert.equal(resolveSelectionDeadline(start, end, Number.NaN), null);
});

/** @returns {Storage} */
function createStorageStub() {
    const data = new Map();

    return {
        getItem(key) {
            return data.has(key) ? data.get(key) : null;
        },
        setItem(key, value) {
            data.set(key, String(value));
        },
        removeItem(key) {
            data.delete(key);
        },
        clear() {
            data.clear();
        },
        key() {
            return null;
        },
        get length() {
            return data.size;
        },
    };
}

test("restores the displayed period from storage for the initial date", () => {
    const store = createStorageStub();

    // Absent → null (first visit / cleared storage); no user keeps the
    // legacy "calendarStartDate" key
    assert.equal(readStoredCurrentStart(null, store), null);

    const anchor = new Date("2026-06-01T00:00:00.000Z");
    storeCurrentStart(anchor, null, store);
    const restored = readStoredCurrentStart(null, store);

    assert.equal(restored?.getTime(), anchor.getTime());
    assert.notEqual(restored, anchor);
    assert.equal(store.getItem("calendarStartDate"), anchor.toISOString());
});

// Accounts sharing one device must not restore each other's browsed period:
// each user id gets its own "calendarStartDate:<user id>" key, and the legacy
// unscoped key stays readable/writable only for a null user.
test("scopes the stored period per user", () => {
    const store = createStorageStub();

    assert.equal(readStoredCurrentStart(7, store), null);

    const anchor = new Date("2026-06-01T00:00:00.000Z");
    storeCurrentStart(anchor, 7, store);

    assert.equal(
        store.getItem("calendarStartDate:7"),
        anchor.toISOString(),
    );
    // The other user does not see this user's period
    assert.equal(readStoredCurrentStart(8, store), null);

    const otherAnchor = new Date("2026-11-10T00:00:00.000Z");
    storeCurrentStart(otherAnchor, 8, store);
    assert.equal(
        readStoredCurrentStart(7, store)?.getTime(),
        anchor.getTime(),
    );
    assert.equal(
        readStoredCurrentStart(8, store)?.getTime(),
        otherAnchor.getTime(),
    );
});

test("returns null for unparsable stored periods and ignores bad writes", () => {
    const store = createStorageStub();

    store.setItem("calendarStartDate", "not-a-date");
    assert.equal(readStoredCurrentStart(null, store), null);

    // Bad args must not write or throw
    storeCurrentStart(null, null, store);
    assert.equal(store.getItem("calendarStartDate"), "not-a-date");
});

test("scrolls the displayed week to just above the now indicator", () => {
    // Week of Oct 11 2026 (00:00 PDT) through Oct 17
    const weekStart = new Date("2026-10-11T07:00:00.000Z");
    const weekEnd = new Date("2026-10-18T07:00:00.000Z");

    // Wednesday 15:00 PDT minus 90 minutes of context above "now"
    assert.deepEqual(
        resolveWeekScrollTime(
            weekStart,
            weekEnd,
            new Date("2026-10-14T22:00:00.000Z"),
        ),
        { hours: 13, minutes: 30, seconds: 0 },
    );
});

test("pins the scroll target at midnight when the context crosses it", () => {
    const weekStart = new Date("2026-10-11T07:00:00.000Z");
    const weekEnd = new Date("2026-10-18T07:00:00.000Z");

    // Sunday 00:30 PDT: 90 minutes back lands on Saturday late evening
    assert.deepEqual(
        resolveWeekScrollTime(
            weekStart,
            weekEnd,
            new Date("2026-10-11T07:30:00.000Z"),
        ),
        { hours: 0, minutes: 0, seconds: 0 },
    );
});

test("falls back to the default slot time when today is outside the week", () => {
    const now = new Date("2026-10-14T22:00:00.000Z");
    const defaultScroll = { hours: 6, minutes: 0, seconds: 0 };

    assert.deepEqual(
        resolveWeekScrollTime(
            new Date("2026-11-08T08:00:00.000Z"), // next week (00:00 PST)
            new Date("2026-11-15T08:00:00.000Z"),
            now,
        ),
        defaultScroll,
    );
    assert.deepEqual(
        resolveWeekScrollTime(
            new Date("2026-10-04T07:00:00.000Z"), // previous week (00:00 PDT)
            new Date("2026-10-11T07:00:00.000Z"),
            now,
        ),
        defaultScroll,
    );
});
