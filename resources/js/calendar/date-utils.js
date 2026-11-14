/**
 * Split a deadline (an ISO 8601 string with UTC offset) into the parts
 * rendered inside calendar chips: the clock time and the meridiem. Chips
 * drop the meridiem first when space runs out — the event's position on the
 * time axis already disambiguates am/pm — so it is rendered as its own node.
 */
export function formatEventTimeParts(isoString, timeZone) {
    if (!isoString) return { value: "", meridiem: "" };

    const parts = new Intl.DateTimeFormat("en-US", {
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
        timeZone,
    }).formatToParts(new Date(isoString));

    const part = (type) =>
        parts.find((candidate) => candidate.type === type)?.value ?? "";

    return {
        value: `${part("hour")}:${part("minute")}`,
        meridiem: part("dayPeriod").toLowerCase(),
    };
}

export function formatTooltipDeadline(isoString, timeZone) {
    if (!isoString) return "none";
    // Replicates the look of toDayDateTimeString() (e.g. "Sun, Jun 1, 2025 3:00 PM")
    return new Intl.DateTimeFormat("en-US", {
        weekday: "short",
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
        timeZone,
    }).format(new Date(isoString));
}

export function formatForServer(date) {
    return date.toISOString();
}

/**
 * Deadline prefill for a month-grid day click: past dates anchor at midnight
 * (a deadline in the past cannot sit in the future), today or later keeps the
 * current clock time. Shared by the desktop date click (calendar.js
 * onDateClick) and the mobile daily list's "Add task" shortcut, which use the
 * identical rule for the same picked date.
 */
export function combineMonthClickDeadline(clicked, now) {
    const nowDateOnly = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
    );
    const isPast = clicked < nowDateOnly;
    return combineDateAndTime(clicked, isPast ? null : now);
}

/**
 * Combine the date of datePart with the time of timePart. Uses midnight when timePart is missing.
 */
export function combineDateAndTime(datePart, timePart) {
    return new Date(
        datePart.getFullYear(),
        datePart.getMonth(),
        datePart.getDate(),
        timePart ? timePart.getHours() : 0,
        timePart ? timePart.getMinutes() : 0,
        timePart ? timePart.getSeconds() : 0,
    );
}

/**
 * Resolve the new deadline from FullCalendar's drop info.
 */
export function resolveNewDeadline(info) {
    if (info.view.type !== "dayGridMonth") {
        return info.event.start;
    }

    const oldDeadlineStr = info.oldEvent.extendedProps?.deadline;
    const oldTime = oldDeadlineStr ? new Date(oldDeadlineStr) : null;

    return combineDateAndTime(info.event.start, oldTime);
}

const WEEK_SCROLL_CONTEXT_MINUTES = 90; // Keep ~1.5h of schedule above the now indicator
const WEEK_DEFAULT_SCROLL_TIME = { hours: 6, minutes: 0, seconds: 0 };

// Persistence of the currently displayed period. Stored on every datesSet so
// a reload reopens the month/week the user last browsed instead of always
// jumping back to today (the view type is restored separately, see the
// "calendarView" key in calendar.js).
//
// The key is scoped per user ("calendarStartDate:<user id>") so accounts
// sharing one device do not restore each other's browsed period. A null
// userId (legacy callers, tests) keeps the plain "calendarStartDate" key.
const STORED_CURRENT_START_KEY = "calendarStartDate";

/**
 * Storage key for the displayed-period start of a user.
 *
 * @param {number | null | undefined} userId - Signed-in user id
 * @returns {string} Per-user key, or the legacy key without a user
 */
function storageKeyFor(userId) {
    if (userId == null) return STORED_CURRENT_START_KEY;
    return `${STORED_CURRENT_START_KEY}:${userId}`;
}

/**
 * Read the persisted start of the calendar's displayed period.
 *
 * @param {number | null | undefined} userId - Signed-in user id
 * @param {Storage | null | undefined} [store] - Storage backend (defaults to
 *   globalThis.localStorage; tests pass a stub)
 * @returns {Date | null} The stored period start, or null when absent,
 *   unparsable, or storage is unavailable
 */
export function readStoredCurrentStart(
    userId,
    store = globalThis.localStorage,
) {
    const raw = store?.getItem?.(storageKeyFor(userId)) ?? "";
    if (!raw) return null;

    const date = new Date(raw);
    return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Persist the start of the calendar's currently displayed period.
 *
 * @param {Date | null | undefined} currentStart - info.view.currentStart
 * @param {number | null | undefined} userId - Signed-in user id
 * @param {Storage | null | undefined} [store] - Storage backend (defaults to
 *   globalThis.localStorage; tests pass a stub)
 * @returns {void}
 */
export function storeCurrentStart(
    currentStart,
    userId,
    store = globalThis.localStorage,
) {
    if (!(currentStart instanceof Date)) return;
    if (!store?.setItem) return;

    store.setItem(storageKeyFor(userId), currentStart.toISOString());
}

/**
 * Deadline for a timeGridWeek drag-to-select creation.
 *
 * FullCalendar fires `select` for every empty-grid click there (a click is a
 * one-snap selection), so week-view creation flows through this resolver:
 * a click-like selection (span equal to one snap unit) anchors the deadline
 * on the selection start — a click on 10:00 still prefills 10:00, matching
 * the previous dateClick behavior. A real drag anchors on the exclusive
 * selection end: dragging 10:00 → 10:30 means "due by 10:30".
 *
 * @param {Date} start - Selection start (info.start)
 * @param {Date} end - Exclusive selection end (info.end)
 * @param {number} snapMs - The selection grid unit (WEEK_SNAP_MS)
 * @returns {Date | null} Deadline instant, or null without a usable range
 */
export function resolveSelectionDeadline(start, end, snapMs) {
    if (!(start instanceof Date) || !(end instanceof Date)) return null;
    if (!Number.isFinite(snapMs) || snapMs <= 0) return null;

    const isClickLike = end.getTime() - start.getTime() <= snapMs;
    const anchor = isClickLike ? start : end;
    // Return a fresh Date: the anchor must never be mutated by downstream
    // form serialization.
    return new Date(anchor.getTime());
}

/**
 * Decide the week view scroll position for the displayed range as a
 * DurationInput for calendar.scrollToTime(). Weeks containing "now" scroll so
 * that some schedule above the current-time indicator stays visible; any other
 * week falls back to FullCalendar's 6:00 default. Crossing midnight backwards
 * clamps to 0:00 (a duration counts from midnight, not from the previous
 * evening). Crossing DST inside the context window shifts the hint by one
 * hour, an acceptable drift for a scroll position.
 */
export function resolveWeekScrollTime(viewStart, viewEnd, now) {
    if (!(viewStart <= now && now < viewEnd)) {
        return { ...WEEK_DEFAULT_SCROLL_TIME };
    }

    const target = new Date(
        now.getTime() - WEEK_SCROLL_CONTEXT_MINUTES * 60 * 1000,
    );
    const targetMidnight = new Date(
        target.getFullYear(),
        target.getMonth(),
        target.getDate(),
    );
    const nowMidnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
    );

    if (target < nowMidnight) {
        return { hours: 0, minutes: 0, seconds: 0 };
    }

    const minutes = Math.floor(
        (target.getTime() - targetMidnight.getTime()) / 60000,
    );

    return {
        hours: Math.floor(minutes / 60),
        minutes: minutes % 60,
        seconds: 0,
    };
}
