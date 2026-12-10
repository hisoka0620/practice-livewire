// Calendar URL state (requirements §5.3). The Calendar keeps the view and
// the displayed period in `view` and `date`, next to the Livewire-owned
// `priority` / `status` filters. All date math uses the browser's local
// calendar date because FullCalendar runs with timeZone: "local".

import { formatDayKey } from "./daily-list.js";

export const MONTH_VIEW = "dayGridMonth";
export const WEEK_VIEW = "timeGridWeek";

/**
 * Whether at least one calendar filter is active. Shared by the mobile
 * filter badge and the Clear Filters button.
 * @param {{ priority?: string, taskStatus?: string } | null | undefined} filters
 * @returns {boolean}
 */
export function hasCalendarFilter(filters) {
    return Boolean(filters?.priority || filters?.taskStatus);
}

/**
 * URL value for a FullCalendar view type.
 * @param {string} viewType
 * @returns {"month" | "week"}
 */
export function viewToParam(viewType) {
    return viewType === WEEK_VIEW ? "week" : "month";
}

/**
 * FullCalendar view type for a URL value. Anything other than "week" is the
 * default month view.
 * @param {string | null | undefined} value
 * @returns {string}
 */
export function viewFromParam(value) {
    return value === "week" ? WEEK_VIEW : MONTH_VIEW;
}

/**
 * Local "YYYY-MM-DD" value for a Date.
 * @param {Date} date
 * @returns {string}
 */
export function formatDateParam(date) {
    return formatDayKey(date);
}

/**
 * Parse a `YYYY-MM-DD` URL value as a local date. Invalid or non-existent
 * dates return null so the caller falls back to today.
 * @param {string | null | undefined} value
 * @returns {Date | null}
 */
export function parseDateParam(value) {
    if (typeof value !== "string") return null;

    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match) return null;

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const date = new Date(year, month - 1, day);

    if (
        date.getFullYear() !== year ||
        date.getMonth() !== month - 1 ||
        date.getDate() !== day
    ) {
        return null;
    }

    return date;
}

function startOfDay(date) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/**
 * Whether the displayed range contains the given day.
 * @param {string} viewType
 * @param {Date} currentStart - info.view.currentStart
 * @param {Date} day
 * @returns {boolean}
 */
export function rangeContainsDay(viewType, currentStart, day) {
    const start = startOfDay(currentStart);
    const target = startOfDay(day);

    if (viewType === WEEK_VIEW) {
        const end = new Date(
            start.getFullYear(),
            start.getMonth(),
            start.getDate() + 7,
        );

        return target >= start && target < end;
    }

    return (
        target.getFullYear() === start.getFullYear() &&
        target.getMonth() === start.getMonth()
    );
}

/**
 * The URL parameters for the displayed calendar range.
 *
 * - `view` is omitted for the month view.
 * - `date` is the first day of the range (1st for month, Sunday for week)
 *   and is omitted when the range contains today.
 *
 * @param {string} viewType
 * @param {Date} currentStart
 * @param {Date} [today]
 * @returns {{ view: string | null, date: string | null }}
 */
export function calendarUrlState(viewType, currentStart, today = new Date()) {
    return {
        view: viewType === WEEK_VIEW ? "week" : null,
        date: rangeContainsDay(viewType, currentStart, today)
            ? null
            : formatDateParam(currentStart),
    };
}

/**
 * Apply calendar state to a query string, preserving unrelated parameters
 * such as `priority` and `status`.
 * @param {string} search - window.location.search
 * @param {{ view: string | null, date: string | null }} state
 * @returns {string}
 */
export function buildCalendarSearch(search, { view, date }) {
    const params = new URLSearchParams(search);

    if (view) {
        params.set("view", view);
    } else {
        params.delete("view");
    }

    if (date) {
        params.set("date", date);
    } else {
        params.delete("date");
    }

    return params.toString();
}
