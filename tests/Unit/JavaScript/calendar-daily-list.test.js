import assert from "node:assert/strict";
import test from "node:test";
import {
    buildDayTasks,
    DAILY_PRIORITY_COLORS,
    dailyPriorityColor,
    dayKeyToDate,
    filterTasksForDay,
    formatDayHeading,
    formatDayKey,
    formatMonthKey,
} from "../../../resources/js/calendar/daily-list.js";

assert.equal(
    Intl.DateTimeFormat().resolvedOptions().timeZone,
    "America/Los_Angeles",
    "calendar date utility tests require TZ=America/Los_Angeles",
);

test("formats local day and month keys", () => {
    assert.equal(
        formatDayKey(new Date(2026, 9, 3, 23, 59)),
        "2026-10-03",
    );
    assert.equal(
        // Midnight before a DST fall-back still keys as its own local day
        formatDayKey(new Date(2026, 10, 1, 0, 0)),
        "2026-11-01",
    );
    assert.equal(formatMonthKey(new Date(2026, 9, 3)), "2026-10");
    assert.equal(formatMonthKey(new Date(2026, 10, 30)), "2026-11");
});

test("parses valid day keys and rejects malformed or rolling ones", () => {
    const parsed = dayKeyToDate("2026-10-03");
    assert.ok(parsed instanceof Date);
    assert.equal(parsed.getFullYear(), 2026);
    assert.equal(parsed.getMonth(), 9);
    assert.equal(parsed.getDate(), 3);
    // Local midnight: no UTC parse shifting the day across time zones
    assert.equal(parsed.getHours(), 0);

    assert.equal(dayKeyToDate(null), null);
    assert.equal(dayKeyToDate(""), null);
    assert.equal(dayKeyToDate("2026-10"), null);
    assert.equal(dayKeyToDate("2026-13-01"), null);
    // "2026-02-31" must not roll over into March 3rd
    assert.equal(dayKeyToDate("2026-02-31"), null);
});

test("filters events into their local day bucket", () => {
    const events = [
        { id: "1", start: "2026-10-03T07:00:00.000Z" }, // 00:00 PDT on Oct 3
        { id: "2", start: "2026-10-04T06:59:00.000Z" }, // 23:59 PDT on Oct 3
        { id: "3", start: "2026-10-04T07:00:00.000Z" }, // Oct 4
        { id: "4", start: null }, // no deadline: never listed
    ];

    const october3 = filterTasksForDay(events, "2026-10-03");
    assert.deepEqual(
        october3.map((event) => event.id),
        ["1", "2"],
    );
    assert.deepEqual(
        filterTasksForDay(events, "2026-10-04").map((event) => event.id),
        ["3"],
    );
    assert.deepEqual(filterTasksForDay(events, "2026-10-05"), []);
});

test("maps daily list rows with time labels and priority colors", () => {
    const events = [
        {
            id: "9",
            title: "Mapped task",
            start: "2026-10-03T17:30:00.000Z", // 10:30 am PDT
            extendedProps: {
                priority: "high",
                completed: true,
            },
        },
    ];

    const [task] = buildDayTasks(events, "2026-10-03", "America/Los_Angeles");
    assert.deepEqual(task, {
        id: 9,
        title: "Mapped task",
        timeLabel: "10:30 am",
        priority: "high",
        completed: true,
        deadlineMs: new Date("2026-10-03T17:30:00.000Z").getTime(),
        color: DAILY_PRIORITY_COLORS.high,
    });
});

test("sorts the daily list by time, then priority, then id", () => {
    const events = [
        // Same 10:00 am instant pair: the high priority goes first, and the
        // equal-priority pair is ordered by id — all after the 9:00 task
        {
            id: "5",
            title: "Ten low",
            start: "2026-10-03T17:00:00.000Z",
            extendedProps: { priority: "low" },
        },
        {
            id: "3",
            title: "Ten high",
            start: "2026-10-03T17:00:00.000Z",
            extendedProps: { priority: "high" },
        },
        {
            id: "2",
            title: "Ten medium",
            start: "2026-10-03T17:00:00.000Z",
            extendedProps: { priority: "medium" },
        },
        {
            id: "1",
            title: "Nine low",
            start: "2026-10-03T16:00:00.000Z",
            extendedProps: { priority: "low" },
        },
    ];

    const order = buildDayTasks(events, "2026-10-03", "America/Los_Angeles").map(
        (task) => task.title,
    );
    assert.deepEqual(order, [
        "Nine low",
        "Ten high",
        "Ten medium",
        "Ten low",
    ]);
});

test("keeps unknown and missing priorities classless with the fallback color", () => {
    assert.equal(dailyPriorityColor("high"), DAILY_PRIORITY_COLORS.high);
    assert.equal(dailyPriorityColor("medium"), DAILY_PRIORITY_COLORS.medium);
    assert.equal(dailyPriorityColor("low"), DAILY_PRIORITY_COLORS.low);
    assert.equal(dailyPriorityColor("meh"), "var(--color-priority-low)");
    assert.equal(dailyPriorityColor(undefined), "var(--color-priority-low)");
    assert.equal(
        buildDayTasks(
            [
                {
                    id: "1",
                    title: "No priority",
                    start: "2026-10-03T17:00:00.000Z",
                    extendedProps: {},
                },
            ],
            "2026-10-03",
            "America/Los_Angeles",
        )[0].color,
        "var(--color-priority-low)",
    );
});

test("formats the selected-day heading", () => {
    assert.equal(formatDayHeading("2026-10-03"), "Saturday, Oct 3");
    assert.equal(formatDayHeading("2026-11-01"), "Sunday, Nov 1");
    assert.equal(formatDayHeading("not-a-day"), "");
});
