// FullCalendar interaction callbacks. They delegate state changes to the
// Alpine host and mutations to Livewire, keeping renderCalendar() focused on
// wiring the calendar instance.

import {
    formatDayKey,
    formatMonthKey,
} from "./daily-list.js";
import {
    formatForServer,
    resolveNewDeadline,
    resolveSelectionDeadline,
    resolveWeekScrollTime,
} from "./date-utils.js";
import { isTouchPointer, WEEK_SNAP_MS } from "./options.js";
import { prefillDeadlineForDay } from "./daily-list-state.js";
import { moreLinkDayKey } from "./popover.js";

/**
 * @param {any} wire Livewire component instance
 * @param {any} host Alpine component instance
 */
export function createCalendarCallbacks(wire, host) {
    return {
        onMoreLinkDidMount(info) {
            // FullCalendar does not guarantee `date` on every more link;
            // never break the mount pipeline over it.
            const date = moreLinkDayKey(info);
            if (!date) return;
            host._moreLinkAnchor = {
                date,
                el: info.el,
                top: info.el?.style?.top ?? null,
            };
        },
        onMoreLinkClick(info) {
            // Mount order cannot tell which of several week badges was
            // clicked, so the click is the authoritative anchor.
            const date =
                moreLinkDayKey(info) ?? host._moreLinkAnchor?.date ?? null;
            host._moreLinkAnchor = {
                date,
                el: info.el,
                top: info.el?.style?.top ?? null,
            };
        },
        onEventDrop(info) {
            const taskId = info.event.id;
            // Month chips are forced allDay for layout, so the task's own
            // flag (not the rendered event's) decides the deadline format.
            const isAllDay = info.event.extendedProps?.isAllDay === true;
            const newDeadline = isAllDay
                ? formatDayKey(info.event.start)
                : formatForServer(resolveNewDeadline(info));

            host.runWireAction(
                wire.updateTaskDeadline(taskId, newDeadline, isAllDay),
                { onFailure: () => info.revert() },
            );
        },
        onDateClick(info) {
            if (info.view.type === "timeGridWeek") {
                // The week grid is selectable: every empty-slot click there
                // also fires `select`, so creation is owned by onSelect alone.
                return;
            }

            const clicked = info.date;

            // Mobile month taps select the day for the list below the grid;
            // creation is the list's Add task shortcut with the same prefill.
            if (host.isMobile) {
                host.selectDay(formatDayKey(clicked));
                return;
            }

            wire.$dispatchTo("task-modal", "open-task-modal", {
                taskId: null, // When null, task-modal treats it as create mode
                prefillDeadline: prefillDeadlineForDay(clicked, new Date()),
            });
        },
        onSelect(info) {
            const deadline = resolveSelectionDeadline(
                info.start,
                info.end,
                WEEK_SNAP_MS,
            );
            if (!deadline) return;

            // Clear the selection highlight behind the opening modal:
            // unselectAuto only clears when clicking elsewhere.
            info.view.calendar.unselect();
            wire.$dispatchTo("task-modal", "open-task-modal", {
                taskId: null, // When null, task-modal treats it as create mode
                prefillDeadline: formatForServer(deadline),
            });
        },
        onDatesSet(info) {
            const viewType = info.view.type;
            // Keep the toolbar toggle and the period heading in sync with the
            // actual view (nav buttons, resize fallback, URL restore alike).
            host.activeView = viewType;
            host.periodTitle = info.view.title;
            if (host.datePickerViewType !== viewType) {
                // Switching between dayGridMonth ⇔ timeGridWeek: rebuild flatpickr
                host.initFlatPickr(viewType);
            } else if (host._skipDatePickerSync) {
                // gotoDate came from flatpickr; don't overwrite the picked
                // date with the week start.
            } else {
                host.syncDatePicker(info.view.currentStart);
            }
            // View switches rebuild FullCalendar's DOM, so rewire observers
            // and the overlay attach point to the latest state.
            host.observeCalendarLayout();
            host.attachOverlayToHarness();
            // Month navigation clears the daily-list selection unless the
            // selected day is still visible in the new period.
            const monthKey = formatMonthKey(info.view.currentStart);
            if (host.selectedDay && !host.selectedDay.startsWith(monthKey)) {
                host.selectedDay = null;
                host.refreshDayTasks();
            }
            host.applySelectedDayHighlight();
            if (viewType === "timeGridWeek") {
                host.calendar.scrollToTime(
                    resolveWeekScrollTime(
                        info.start,
                        info.end,
                        new Date(),
                    ),
                );
            }
            // Keep the URL in sync so a reload or bookmark reopens the same
            // view and period (requirements §5.3).
            host.syncUrlFromView(info.view);
            host.runWireAction(
                wire.loadEvents(
                    info.start.toISOString(),
                    info.end.toISOString(),
                ),
            );
        },
        onEventClick(info) {
            info.jsEvent.preventDefault();
            // In the mobile month view dots are visual only; the day list
            // below the grid owns task inspection and actions.
            if (host.isMobile) return;
            // Touch devices hide the ⋮ trigger, so a chip tap opens the action
            // menu at the tap point; desktop keeps trigger → menu, body →
            // modal.
            if (isTouchPointer()) {
                host.openContextMenu(info.jsEvent, info.event);
                return;
            }

            const actionTrigger = info.jsEvent.target.closest(
                ".fc-event-actions-trigger",
            );
            if (actionTrigger) {
                host.openContextMenu(info.jsEvent, info.event, actionTrigger);
                return;
            }

            const taskId = info.event.id;
            if (!taskId) return;
            wire.$dispatchTo("task-modal", "open-task-modal", {
                taskId: Number(taskId),
            });
        },
        onEventContextMenu(jsEvent, event) {
            // Mobile cells are visual only: no right-click menu.
            if (host.isMobile) return;
            host.openContextMenu(jsEvent, event);
        },
    };
}
