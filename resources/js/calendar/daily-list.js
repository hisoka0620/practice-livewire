// Mobile daily task list (under the month grid): pure filtering, sorting and
// formatting so the Alpine component (calendar.js) stays thin and the logic
// is unit-testable (tests/Unit/JavaScript/calendar-daily-list.test.js).
//
// Day keys use the browser's LOCAL calendar date on purpose: FullCalendar
// runs with timeZone: "local" (createCalendarOptions) and stamps its day
// cells with local data-date="YYYY-MM-DD" attributes, so selection, cell
// highlighting, and the daily filtering must share the same day definition.

import { formatEventTimeParts } from "./date-utils.js";

/**
 * Priority dot colors for the mobile month view and the daily list rows.
 * The values resolve from the shared `--color-priority-*` theme tokens in
 * resources/css/app.css (the single source of the priority palette) so chips,
 * dots, and the legend swatches never drift apart.
 */
export const DAILY_PRIORITY_COLORS = {
    low: "var(--color-priority-low)",
    medium: "var(--color-priority-medium)",
    high: "var(--color-priority-high)",
};

const FALLBACK_PRIORITY_COLOR = "var(--color-priority-low)";

/**
 * @param {string | undefined} priority - "low" | "medium" | "high" | ""
 * @returns {string} The dot color for the priority
 */
export function dailyPriorityColor(priority) {
    const key = String(priority ?? "").toLowerCase();
    return DAILY_PRIORITY_COLORS[key] ?? FALLBACK_PRIORITY_COLOR;
}

/**
 * Local "YYYY-MM-DD" key of a Date (see module comment for why local).
 * @param {Date} date
 * @returns {string}
 */
export function formatDayKey(date) {
    const pad = (value) => String(value).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
        date.getDate(),
    )}`;
}

/**
 * Local "YYYY-MM" key of a Date (the displayed month of a FullCalendar
 * view's currentStart).
 * @param {Date} date
 * @returns {string}
 */
export function formatMonthKey(date) {
    return formatDayKey(date).slice(0, 7);
}

/**
 * Parse a "YYYY-MM-DD" day key into a local Date at midnight. Returns null
 * for malformed or rolling keys ("2026-02-31" must not become March 3rd).
 * @param {string | null | undefined} dayKey
 * @returns {Date | null}
 */
export function dayKeyToDate(dayKey) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dayKey ?? ""));
    if (!match) return null;

    const [year, month, day] = match.slice(1).map(Number);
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

/**
 * Events whose deadline instant falls on the local day of dayKey.
 * @param {Array<{ start?: string | null }>} events - Raw calendar events
 * @param {string} dayKey - "YYYY-MM-DD" (local)
 * @returns {Array} The events of that day
 */
export function filterTasksForDay(events, dayKey) {
    return events.filter((event) => {
        if (!event?.start) return false;
        return formatDayKey(new Date(event.start)) === dayKey;
    });
}

const PRIORITY_RANK = { high: 3, medium: 2, low: 1 };

/**
 * Daily list order: time ascending, identical times by the higher priority
 * first, and the id as the deterministic final tiebreak. (The month grid's
 * chip order in options.js stays priority-first — this comparator is only
 * for the day list.)
 * @param {{ deadlineMs: number, priority: string, id: number }} first
 * @param {{ deadlineMs: number, priority: string, id: number }} second
 */
function compareDailyTasks(first, second) {
    return (
        first.deadlineMs - second.deadlineMs ||
        (PRIORITY_RANK[second.priority] ?? 0) -
            (PRIORITY_RANK[first.priority] ?? 0) ||
        first.id - second.id
    );
}

/**
 * Build the mobile daily list rows for one day: filter by the local day,
 * sort by time then priority, and map to the plain objects the Alpine
 * template renders.
 * @param {Array<{ id: string | number, title?: string, start?: string | null, extendedProps?: object }>} events
 * @param {string} dayKey - "YYYY-MM-DD" (local)
 * @param {string} timeZone - IANA time zone for the clock time label
 * @returns {Array<{ id: number, title: string, timeLabel: string, priority: string, completed: boolean, deadlineMs: number, color: string }>}
 */
export function buildDayTasks(events, dayKey, timeZone) {
    return filterTasksForDay(events, dayKey)
        .map((event) => {
            const props = event.extendedProps ?? {};
            const parts = formatEventTimeParts(event.start, timeZone);
            const timeLabel = parts.value
                ? `${parts.value} ${parts.meridiem}`.trim()
                : "";
            const priority = String(props.priority ?? "").toLowerCase();

            return {
                id: Number(event.id),
                title: String(event.title ?? ""),
                timeLabel,
                priority,
                completed: Boolean(props.completed),
                deadlineMs: new Date(event.start).getTime(),
                color: dailyPriorityColor(priority),
            };
        })
        .sort(compareDailyTasks);
}

/**
 * Human heading for the selected day ("Saturday, Oct 3") in the daily list.
 * @param {string} dayKey - "YYYY-MM-DD" (local)
 * @returns {string}
 */
export function formatDayHeading(dayKey) {
    const date = dayKeyToDate(dayKey);
    if (!date) return "";

    return new Intl.DateTimeFormat("en-US", {
        weekday: "long",
        month: "short",
        day: "numeric",
    }).format(date);
}
