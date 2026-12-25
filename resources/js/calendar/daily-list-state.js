// Mobile daily-list state: day selection, row building, cell highlight and
// the modal shortcuts. The pure prefill helper is shared with desktop date
// clicks so both entry points anchor deadlines identically.

import {
    buildDayTasks,
    dayKeyToDate,
    formatDayHeading,
} from "./daily-list.js";
import {
    combineMonthClickDeadline,
    formatForServer,
} from "./date-utils.js";

/**
 * ISO deadline used when creating a task from a day click. Past days anchor
 * at midnight; today and later keep the current time.
 * @param {Date} clicked
 * @param {Date} now
 * @returns {string}
 */
export function prefillDeadlineForDay(clicked, now) {
    return formatForServer(combineMonthClickDeadline(clicked, now));
}

/** @param {any} host Alpine component instance */
export function selectDay(host, dayKey) {
    if (!dayKeyToDate(dayKey)) return;
    host.selectedDay = dayKey;
    refreshDayTasks(host);
    applySelectedDayHighlight(host);
}

/** @param {any} host Alpine component instance */
export function refreshDayTasks(host) {
    host.dayTasks = host.selectedDay
        ? buildDayTasks(host._rawEvents, host.selectedDay, host.userTimeZone)
        : [];
    host.dayHeading = host.selectedDay
        ? formatDayHeading(host.selectedDay)
        : "";
}

/** @param {any} host Alpine component instance */
export function applySelectedDayHighlight(host) {
    // A singleton page element (not host.$el): this runs from both
    // FullCalendar callbacks and x-on handlers, where $el would resolve to
    // the handler's own element instead of the component root.
    const calendarEl = document.getElementById("task-calendar");
    if (!calendarEl) return;

    for (const cell of calendarEl.querySelectorAll(
        ".fc-daygrid-day.fc-day-selected",
    )) {
        cell.classList.remove("fc-day-selected");
    }
    if (!host.selectedDay) return;

    const cell = calendarEl.querySelector(
        `.fc-daygrid-day[data-date="${host.selectedDay}"]`,
    );
    cell?.classList.add("fc-day-selected");
}

/**
 * @param {any} host Alpine component instance
 * @param {any} wire Livewire component instance
 * @param {Date} now Injectable for deterministic tests
 */
export function openCreateForSelectedDay(host, wire, now = new Date()) {
    if (!host.selectedDay) return;
    const clicked = dayKeyToDate(host.selectedDay);
    if (!clicked) return;
    wire.$dispatchTo("task-modal", "open-task-modal", {
        taskId: null, // When null, task-modal treats it as create mode
        prefillDeadline: prefillDeadlineForDay(clicked, now),
    });
}

/**
 * @param {any} host Alpine component instance
 * @param {any} wire Livewire component instance
 * @param {string | number | null | undefined} taskId
 */
export function openTaskFromDayList(host, wire, taskId) {
    if (!taskId) return;
    wire.$dispatchTo("task-modal", "open-task-modal", {
        taskId: Number(taskId),
    });
}
