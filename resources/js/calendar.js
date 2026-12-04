import { Calendar } from "@fullcalendar/core";
import flatpickr from "flatpickr";
import monthSelectPlugin from "flatpickr/dist/plugins/monthSelect/index.js";
import { getUserTimeZone } from "./deadline";
import {
    attachCalendarOverlay,
    createCalendarLayoutObserver,
    createCommandSurfaceUpdateObserver,
} from "./calendar/layout";
import { createLoadingState } from "./calendar/loading-state";
import { registerCalendarCommitLoadingHook } from "./calendar/commit-hook";
import {
    observeMoreOverlayBadges,
    processEventsByView,
} from "./calendar/event-utils";
import {
    createCalendarOptions,
    createEventTooltipController,
    getCalendarHeight,
    getDayHeaderFormat,
    getDayMaxEvents,
    isTouchPointer,
    MOBILE_CALENDAR_MAX_WIDTH,
    MOBILE_DOT_MAX_EVENTS,
    WEEK_SNAP_MS,
} from "./calendar/options";
import {
    combineMonthClickDeadline,
    formatForServer,
    resolveNewDeadline,
    resolveSelectionDeadline,
    resolveWeekScrollTime,
} from "./calendar/date-utils";
import {
    buildCalendarSearch,
    calendarUrlState,
    hasCalendarFilter,
    parseDateParam,
    viewFromParam,
} from "./calendar/url-state";
import {
    buildDayTasks,
    dayKeyToDate,
    formatDayHeading,
    formatDayKey,
    formatMonthKey,
} from "./calendar/daily-list";

//
const LOADING_DELAY_MS = 200;

/**
 * Resolve the local day key of a "+N more" link. Some week-view badges do
 * not carry `date`, but their time column does.
 * @param {{date?: Date, el?: Element | null}} info
 */
function moreLinkDayKey(info) {
    if (info.date instanceof Date) return formatDayKey(info.date);
    return (
        info.el?.closest?.(".fc-timegrid-col")?.getAttribute("data-date") ??
        null
    );
}

/**
 * Alpine data for the calendar view.
 */
export default (wire) => ({
    calendar: null,
    userTimeZone: getUserTimeZone(),
    flatPickr: null, // flatpickr (month select) instance
    isLoading: false,
    _loadingState: null,
    errorMessage: "",
    datePickerViewType: "dayGridMonth",
    _skipDatePickerSync: false, // Skips overwriting the displayed date when gotoDate was triggered by flatpickr's own selection
    _preferredView: "dayGridMonth", // The view restored from the URL `view` parameter
    _destroyed: false, // Guards against Livewire.hook running after this component is destroyed
    _offCommitHook: null,
    _onScroll: null, // Function reference passed to document.addEventListener("scroll", ...) (kept so removeEventListener gets the same reference)
    _onWindowResize: null,
    _onOrientationChange: null,
    _responsiveFrame: null, // Debounced resize/orientation sync
    _responsiveUpdateTimer: null, // FullCalendar updateSize after the resize storm
    _popoverObserver: null, // Removes popovers FullCalendar re-creates while mobile
    _moreLinkAnchor: null, // Last mounted "+N more" link, used to reposition its popover
    _calendarEl: null,
    _onCalendarMouseDown: null,
    _wasMobile: null, // Last breakpoint state; entering mobile closes the popover
    _lastViewportWidth: null, // Last measured width, used to reposition popovers
    _popoverRepositionTimer: null, // Deferred second pass after FullCalendar re-renders
    _layoutResizeObserver: null, // ResizeObserver watching the weekday header height (reflects --fc-header-height)
    _commandSurfaceResizeObserver: null, // ResizeObserver watching the toolbar + filter bar; triggers FullCalendar updateSize()
    _moreBadgeObserver: null, // MutationObserver re-applying the "+N more" badge placement and the day-end chip clamp
    _eventTooltipController: null,
    _initialDate: null, // The displayed period restored from the URL `date` parameter
    activeView: "dayGridMonth", // Mirrors calendar.view.type so the toolbar's Month/Week toggle can mark the active segment
    periodTitle: "", // Mirrors calendar.view.title for the command bar's period heading
    isMobile: false, // Drives the toolbar's Week toggle (x-show/:disabled) — reactive so Livewire morphs cannot wipe it
    selectedDay: null, // Local "YYYY-MM-DD" key of the highlighted day in the month grid (the mobile daily list); null = no selection
    dayTasks: [], // Sorted tasks of selectedDay for the mobile daily list
    dayHeading: "", // Human label of selectedDay ("Saturday, Oct 3") for the daily list
    _rawEvents: [], // Last fetched raw events (the daily list filters them client-side)
    contextMenu: {
        visible: false,
        x: 0,
        y: 0,
        taskId: null,
        isCompleted: false,
    }, // State of the context menu shown on right click
    // Single source for the mobile filter badge and the Clear Filters button;
    // nested Alpine scopes read this inherited getter.
    get hasFilter() {
        return hasCalendarFilter(wire.filters);
    },
    init() {
        this._destroyed = false;
        this._loadingState = createLoadingState(
            LOADING_DELAY_MS,
            (isLoading) => {
                this.isLoading = isLoading;
            },
        );
        // Restore the view and the displayed period from the URL so a reload
        // or a bookmark reopens the same month/week (requirements §5.3).
        const urlState = new URLSearchParams(window.location.search);
        this._preferredView = viewFromParam(urlState.get("view"));
        this._initialDate = parseDateParam(urlState.get("date"));
        // The daily list opens with today selected (month navigation clears
        // it, see onDatesSet — a restored period on another month drops it).
        this.selectedDay = formatDayKey(new Date());
        // Fires every time the calendarEvents property is updated
        wire.on("calendarEventsUpdated", (payload) => {
            if (!this.calendar) return;
            const rawEvents = payload?.events ?? payload ?? [];
            // Keep the raw events for the mobile daily list (client-side
            // filtering by the selected day)
            this._rawEvents = rawEvents;
            // Process events according to the current view
            const events = processEventsByView(
                rawEvents,
                this.calendar.view.type,
            );
            this.calendar.removeAllEventSources();
            this.calendar.addEventSource(events);
            this.toggleNoEventsMessage(events.length === 0);
            this.refreshDayTasks();
        });

        // Detect this component's communication (property updates, method calls)
        // and reflect only filter-related operations in isLoading (month/week
        // navigation remains handled by datesSet → runWireAction)
        this._offCommitHook = registerCalendarCommitLoadingHook({
            hook: window.Livewire.hook.bind(window.Livewire),
            componentId: wire.$id,
            isDestroyed: () => this._destroyed,
            startLoading: () => this.startLoading(),
            notifyError: (message) => this.notifyError(message),
        });

        // Close the menu on scroll
        this._onScroll = () => this.closeContextMenu();
        document.addEventListener("scroll", this._onScroll, true);

        if (this._onWindowResize) {
            window.removeEventListener("resize", this._onWindowResize);
        }
        if (this._onOrientationChange) {
            window.removeEventListener(
                "orientationchange",
                this._onOrientationChange,
            );
        }
        // DevTools' device toolbar (and real rotation) fires resize bursts.
        // Coalesce them into one sync on the next frame so FullCalendar is
        // never re-rendered mid-burst by several setOption calls.
        this._onWindowResize = () => this.scheduleResponsiveSync();
        this._onOrientationChange = () => this.scheduleResponsiveSync();
        window.addEventListener("resize", this._onWindowResize);
        window.addEventListener("orientationchange", this._onOrientationChange);

        this.renderCalendar();
        this.syncResponsiveView();
        this.initFlatPickr();
    },
    destroy() {
        this._destroyed = true;
        // Unregister the Livewire hook (safe to call)
        if (typeof this._offCommitHook === "function") {
            this._offCommitHook();
        }
        document.removeEventListener("scroll", this._onScroll, true);
        if (this._onWindowResize) {
            window.removeEventListener("resize", this._onWindowResize);
            this._onWindowResize = null;
        }
        if (this._onOrientationChange) {
            window.removeEventListener(
                "orientationchange",
                this._onOrientationChange,
            );
            this._onOrientationChange = null;
        }
        if (this._responsiveFrame !== null) {
            globalThis.cancelAnimationFrame(this._responsiveFrame);
            this._responsiveFrame = null;
        }
        if (this._responsiveUpdateTimer) {
            globalThis.clearTimeout(this._responsiveUpdateTimer);
            this._responsiveUpdateTimer = null;
        }
        this._popoverObserver?.disconnect();
        this._popoverObserver = null;
        this.removeCalendarMouseDownListener();
        this.removeCalendarDayClickListener();
        if (this._popoverRepositionTimer) {
            globalThis.clearTimeout(this._popoverRepositionTimer);
            this._popoverRepositionTimer = null;
        }
        this._layoutResizeObserver?.disconnect();
        this._commandSurfaceResizeObserver?.disconnect();
        this._commandSurfaceResizeObserver = null;
        this._moreBadgeObserver?.disconnect();
        this._moreBadgeObserver = null;
        this.flatPickr?.destroy();
        this.calendar?.destroy();
        this._eventTooltipController?.destroy();
        this._eventTooltipController = null;
        this.calendar = null;
    },
    /**
     * Initialize flatpickr (monthSelect plugin) for month jumping.
     * Enabling allowInput structurally avoids bugs specific to the browser's
     * native month input widget when typing directly (auto year completion, 0000/1901, etc).
     */
    initFlatPickr(viewType = "dayGridMonth") {
        const inputEl =
            this.$refs?.datePicker ||
            this.$el.querySelector('[x-ref="datePicker"]');
        if (!inputEl) return;

        // Prevent double initialization (guards against Livewire re-renders and Alpine re-init)
        if (this.flatPickr) {
            this.flatPickr.destroy();
            this.flatPickr = null;
        }

        this.datePickerViewType = viewType;

        const viewOptions =
            viewType === "dayGridMonth"
                ? {
                    plugins: [
                        // @ts-expect-error The package declaration models this plugin constructor as a void-returning function.
                        new monthSelectPlugin({
                            shorthand: true,
                            dateFormat: "Y-m",
                            altFormat: "F Y",
                            theme: "dark",
                        }),
                    ],
                    dateFormat: "Y-m",
                    altFormat: "F Y",
                }
                : {
                    dateFormat: "Y-m-d",
                    altFormat: "F j, Y",
                };

        this.flatPickr = flatpickr(inputEl, {
            ...viewOptions,
            altInput: true,
            disableMobile: true,
            defaultDate: this.calendar?.getDate() ?? new Date(),
            onChange: (_selectedDates, dateStr) => this.jumpToDate(dateStr),
        });
        // Stable hook for tests and styling: the visible altInput mirrors the
        // displayed period (the hidden original input keeps the x-ref)
        this.flatPickr.altInput?.setAttribute(
            "data-calendar-toolbar-date",
            "",
        );
    },
    /**
     * Sync only flatpickr's displayed value to the FullCalendar display period.
     * @param {Date} currentStart - info.view.currentStart
     */
    syncDatePicker(currentStart) {
        if (!this.flatPickr) return;

        this.flatPickr.setDate(currentStart, false);
    },
    renderCalendar() {
        if (!this.$el) {
            return;
        }

        const calendarEl = this.$el.querySelector("#task-calendar");
        if (!calendarEl) {
            return;
        }

        this.calendar?.destroy();
        this._eventTooltipController?.destroy();
        this._eventTooltipController = null;
        this.removeCalendarMouseDownListener();
        this.removeCalendarDayClickListener();
        if (this._popoverRepositionTimer) {
            globalThis.clearTimeout(this._popoverRepositionTimer);
            this._popoverRepositionTimer = null;
        }
        this._moreBadgeObserver?.disconnect();
        this._moreBadgeObserver = null;

        // While the context menu is open, swallow the click that closes it
        // during the capture phase of mousedown, so it never reaches
        // FullCalendar's own click detection (which starts from mousedown)
        this._calendarEl = calendarEl;
        this._onCalendarMouseDown = (jsEvent) => {
            if (this.contextMenu.visible) {
                jsEvent.preventDefault();
                jsEvent.stopPropagation();
                this.closeContextMenu();
            }
        };
        calendarEl.addEventListener(
            "mousedown",
            this._onCalendarMouseDown,
            true,
        );

        // Mobile month cells are visual only, but the whole cell is the day
        // selection target: a tap on a dot, the "+N more" link, the date
        // number or empty space selects the day for the list below the grid.
        // Only click is handled here, so long-press drag still works.
        this._onCalendarDayClick = (jsEvent) => {
            if (!this.isMobile || this.calendar?.view.type !== "dayGridMonth") {
                return;
            }
            const cell = jsEvent.target.closest(".fc-daygrid-day[data-date]");
            if (!cell) return;
            this.selectDay(cell.getAttribute("data-date"));
        };
        calendarEl.addEventListener("click", this._onCalendarDayClick, true);

        this._eventTooltipController = createEventTooltipController({
            userTimeZone: this.userTimeZone,
        });
        this.calendar = new Calendar(
            calendarEl,
            createCalendarOptions({
                userTimeZone: this.userTimeZone,
                eventTooltipController: this._eventTooltipController,
                isMobileEventRendering: () => this.isMobile,
                onMoreLinkDidMount: (info) => {
                    // FullCalendar does not guarantee `date` on every more
                    // link; never break the mount pipeline over it.
                    const date = moreLinkDayKey(info);
                    if (!date) return;
                    this._moreLinkAnchor = {
                        date,
                        el: info.el,
                        top: info.el?.style?.top ?? null,
                    };
                },
                onMoreLinkClick: (info) => {
                    // Mount order cannot tell which of several week badges
                    // was clicked, so the click is the authoritative anchor.
                    const date =
                        moreLinkDayKey(info) ?? this._moreLinkAnchor?.date ?? null;
                    this._moreLinkAnchor = {
                        date,
                        el: info.el,
                        top: info.el?.style?.top ?? null,
                    };
                },
                initialView: this._preferredView,
                initialDate: this._initialDate,
                onEventDrop: (info) => {
                    const taskId = info.event.id;
                    // Month chips are forced allDay for layout, so the task's
                    // own flag (not the rendered event's) decides the
                    // deadline format: an all-day task keeps a date-only
                    // deadline, a timed task keeps its instant.
                    const isAllDay =
                        info.event.extendedProps?.isAllDay === true;
                    const newDeadline = isAllDay
                        ? formatDayKey(info.event.start)
                        : formatForServer(resolveNewDeadline(info));

                    this.runWireAction(
                        wire.updateTaskDeadline(
                            taskId,
                            newDeadline,
                            isAllDay,
                        ),
                        {
                            onFailure: () => info.revert(),
                        },
                    );
                },
                onDateClick: (info) => {
                    if (info.view.type === "timeGridWeek") {
                        // The week grid is selectable: every empty-slot click
                        // there also fires `select` (a one-snap selection), so
                        // creation is owned by onSelect alone — dispatching
                        // here too would open the task modal twice.
                        return;
                    }

                    const clicked = info.date;

                    // Mobile month view: a day tap selects it for the daily
                    // list instead of opening the create modal — creation is
                    // the daily list's "Add task" shortcut
                    // (openCreateForSelectedDay) with the same prefill rule.
                    if (this.isMobile) {
                        this.selectDay(formatDayKey(clicked));
                        return;
                    }

                    const deadline = combineMonthClickDeadline(
                        clicked,
                        new Date(),
                    );

                    wire.$dispatchTo("task-modal", "open-task-modal", {
                        taskId: null, // When null, task-modal treats it as create mode
                        prefillDeadline: formatForServer(deadline),
                    });
                },
                onSelect: (info) => {
                    const deadline = resolveSelectionDeadline(
                        info.start,
                        info.end,
                        WEEK_SNAP_MS,
                    );
                    if (!deadline) return;

                    // Clear the selection highlight behind the opening modal:
                    // unselectAuto only clears when clicking elsewhere, so the
                    // block would otherwise stay highlighted after the modal
                    // closes.
                    info.view.calendar.unselect();
                    wire.$dispatchTo("task-modal", "open-task-modal", {
                        taskId: null, // When null, task-modal treats it as create mode
                        prefillDeadline: formatForServer(deadline),
                    });
                },
                onDatesSet: (info) => {
                    const viewType = info.view.type;
                    // Keep the toolbar's Month/Week toggle and the period
                    // heading in sync with the actual view (covers nav
                    // buttons, resize fallback, and the URL-restored view
                    // alike)
                    this.activeView = viewType;
                    this.periodTitle = info.view.title;
                    if (this.datePickerViewType !== viewType) {
                        // Switching between dayGridMonth ⇔ timeGridWeek: rebuild flatpickr
                        this.initFlatPickr(viewType);
                    } else if (this._skipDatePickerSync) {
                        // gotoDate was triggered by flatpickr's own selection,
                        // so skip to avoid overwriting the picked date with the week start
                    } else {
                        // Navigation via prev/next/today buttons: sync the displayed value
                        this.syncDatePicker(info.view.currentStart);
                    }
                    // On view switch FullCalendar rebuilds its DOM, so rewire
                    // observers and the overlay attach point to the latest state
                    this.observeCalendarLayout();
                    this.attachOverlayToHarness();
                    // Month navigation clears the daily-list selection unless
                    // the selected day is still visible in the new period
                    // (covers prev/next, the picker jump, and the restored
                    // period on the first datesSet — today's selection only
                    // survives when today is actually on screen).
                    const monthKey = formatMonthKey(info.view.currentStart);
                    if (
                        this.selectedDay &&
                        !this.selectedDay.startsWith(monthKey)
                    ) {
                        this.selectedDay = null;
                        this.refreshDayTasks();
                    }
                    this.applySelectedDayHighlight();
                    if (viewType === "timeGridWeek") {
                        // Keep some schedule above the now indicator when
                        // entering (or navigating) a week
                        this.calendar.scrollToTime(
                            resolveWeekScrollTime(
                                info.start,
                                info.end,
                                new Date(),
                            ),
                        );
                    }
                    // Keep the URL in sync so a reload or bookmark reopens the
                    // same view and period (requirements §5.3).
                    this.syncUrlFromView(info.view);
                    this.runWireAction(
                        wire.loadEvents(
                            info.start.toISOString(),
                            info.end.toISOString(),
                        ),
                    );
                },
                onEventClick: (info) => {
                    info.jsEvent.preventDefault();
                    // In the mobile month view dots are visual only; the
                    // day list below the grid owns task inspection/actions.
                    if (this.isMobile) return;
                    // Touch devices hide the ⋮ trigger (calendar.css hides it
                    // under the shared touch rule): the chip tap itself opens
                    // the action menu at the tap point, whose Edit item opens
                    // the task modal. Desktop keeps trigger → menu, body →
                    // modal.
                    if (isTouchPointer()) {
                        this.openContextMenu(info.jsEvent, info.event);
                        return;
                    }

                    const actionTrigger = info.jsEvent.target.closest(
                        ".fc-event-actions-trigger",
                    );
                    if (actionTrigger) {
                        // Regardless of view width, ⋮ opens the context menu and the event body opens the modal
                        this.openContextMenu(
                            info.jsEvent,
                            info.event,
                            actionTrigger,
                        );
                        return;
                    }

                    const taskId = info.event.id;
                    if (!taskId) return;
                    wire.$dispatchTo("task-modal", "open-task-modal", {
                        taskId: Number(taskId),
                    });
                },
                onEventContextMenu: (jsEvent, event) => {
                    // Mobile cells are visual only: no right-click menu.
                    if (this.isMobile) return;
                    this.openContextMenu(jsEvent, event);
                },
            }),
        );

        // Watch FullCalendar's DOM patches before the first render: it
        // re-applies inline styles in place without re-running mount hooks
        // (there is no moreLinkDidUpdate), which would drop the "+N more"
        // badge placement and the day-end chip clamp. The observer
        // re-applies them in a rAF callback, before the frame is painted.
        this._moreBadgeObserver = observeMoreOverlayBadges(calendarEl);
        this.calendar.render();
        // Right after the first render, start watching the header height and attach the overlay to the harness
        this.observeCalendarLayout();
        this.attachOverlayToHarness();
        this.observeMobilePopovers();
    },

    scheduleResponsiveSync() {
        if (this._responsiveFrame !== null) {
            globalThis.cancelAnimationFrame(this._responsiveFrame);
        }
        this._responsiveFrame = globalThis.requestAnimationFrame(() => {
            this._responsiveFrame = null;
            if (this._destroyed) return;
            this.syncResponsiveView();
            // FullCalendar's own resize listener runs in the same event. Force
            // one final size sync after it so the harness settles (active →
            // passive) instead of staying on the old desktop view.
            if (this._responsiveUpdateTimer) {
                globalThis.clearTimeout(this._responsiveUpdateTimer);
            }
            this._responsiveUpdateTimer = globalThis.setTimeout(() => {
                this._responsiveUpdateTimer = null;
                if (!this._destroyed) {
                    this.calendar?.updateSize();
                }
            }, 0);
        });
    },

    observeMobilePopovers() {
        this._popoverObserver?.disconnect();
        if (typeof MutationObserver === "undefined") return;

        // Observe the whole document: FullCalendar may append its popover
        // outside #task-calendar when the harness is re-created on resize.
        // Mobile never owns a popover, so remove any node that appears.
        this._popoverObserver = new MutationObserver(() => {
            if (!this.isMobile) return;
            if (document.querySelector(".fc-popover")) {
                this.closeOpenPopover();
            }
        });
        this._popoverObserver.observe(document, {
            childList: true,
            subtree: true,
        });
    },

    syncResponsiveView() {
        // Chrome's device toolbar (mobile emulation) can leave innerWidth at
        // the old width while the CSS layout viewport has already changed.
        // clientWidth is the layout width the calendar is actually sized to.
        const viewportWidth = document.documentElement.clientWidth;
        const isMobile = viewportWidth <= MOBILE_CALENDAR_MAX_WIDTH;
        const widthChanged =
            this._lastViewportWidth !== null &&
            this._lastViewportWidth !== viewportWidth;
        this._wasMobile = isMobile;
        this._lastViewportWidth = viewportWidth;
        // Set this before any DOM work so the popover observer sees the
        // current breakpoint even when FullCalendar mutates synchronously.
        this.isMobile = isMobile;

        // Mobile never owns a popover. Close on every sync while mobile, not
        // just on the breakpoint transition: a resize burst can re-create it
        // after the first close, and the previous state would miss that.
        if (isMobile) {
            if (this._popoverRepositionTimer) {
                globalThis.clearTimeout(this._popoverRepositionTimer);
                this._popoverRepositionTimer = null;
            }
            this.closeOpenPopover();
        }

        if (!this.calendar) return;

        const dayMaxEvents = isMobile
            ? MOBILE_DOT_MAX_EVENTS
            : getDayMaxEvents(viewportWidth);
        const dayHeaderFormat = getDayHeaderFormat();
        const calendarHeight = getCalendarHeight(viewportWidth);
        if (this.calendar.getOption("dayMaxEvents") !== dayMaxEvents) {
            this.calendar.setOption("dayMaxEvents", dayMaxEvents);
        }
        if (
            this.calendar.getOption("dayHeaderFormat")?.weekday !==
            dayHeaderFormat.weekday
        ) {
            this.calendar.setOption("dayHeaderFormat", dayHeaderFormat);
        }
        if (this.calendar.getOption("height") !== calendarHeight) {
            this.calendar.setOption("height", calendarHeight);
        }

        if (isMobile && this.calendar.view.type === "timeGridWeek") {
            this.calendar.changeView("dayGridMonth");
        }

        // Between widths where popovers are allowed, an open one follows its
        // source in both views (month: its day cell; week: the clicked
        // "+N more" badge). First pass keeps it inside the harness right
        // away; the deferred pass runs after FullCalendar's own resize
        // re-render so the final element coordinates are used.
        if (!isMobile && widthChanged) {
            this.repositionOpenPopover();
            if (this._popoverRepositionTimer) {
                globalThis.clearTimeout(this._popoverRepositionTimer);
            }
            this._popoverRepositionTimer = globalThis.setTimeout(() => {
                this._popoverRepositionTimer = null;
                this.repositionOpenPopover();
            }, 150);
        }
    },

    // Command bar handlers (x-calendar.toolbar). They delegate to
    // FullCalendar; datesSet then syncs the picker, the toggle state, and
    // the event fetch exactly as native toolbar navigation did.
    goPrev() {
        this.calendar?.prev();
    },
    goNext() {
        this.calendar?.next();
    },
    goToday() {
        this.calendar?.today();
        // Returning to the current month re-selects today for the daily list
        // (datesSet keeps it — the month contains today)
        this.selectedDay = formatDayKey(new Date());
        this.refreshDayTasks();
        this.applySelectedDayHighlight();
    },
    changeView(viewType) {
        this.calendar?.changeView(viewType);
    },

    /**
     * Select a day for the mobile daily task list and highlight its cell.
     * @param {string} dayKey - Local "YYYY-MM-DD" (formatDayKey output)
     */
    selectDay(dayKey) {
        if (!dayKeyToDate(dayKey)) return;
        this.selectedDay = dayKey;
        this.refreshDayTasks();
        this.applySelectedDayHighlight();
    },

    /** Rebuild the daily list rows from the fetched events. */
    refreshDayTasks() {
        this.dayTasks = this.selectedDay
            ? buildDayTasks(this._rawEvents, this.selectedDay, this.userTimeZone)
            : [];
        this.dayHeading = this.selectedDay
            ? formatDayHeading(this.selectedDay)
            : "";
    },

    /**
     * Mirror selectedDay onto the month grid's day cells (.fc-day-selected).
     * Called after every FullCalendar DOM rebuild (datesSet) and on selection
     * changes; the cells live inside the wire:ignore'd container, so plain
     * class toggles survive Livewire morphs.
     */
    applySelectedDayHighlight() {
        // A singleton page element (not this.$el): this method runs both from
        // FullCalendar callbacks (datesSet/dateClick closures) and from
        // x-on handlers, where Alpine's $el resolves to the handler's own
        // element (e.g. the Today button), not the component root.
        const calendarEl = document.getElementById("task-calendar");
        if (!calendarEl) return;

        for (const cell of calendarEl.querySelectorAll(
            ".fc-daygrid-day.fc-day-selected",
        )) {
            cell.classList.remove("fc-day-selected");
        }
        if (!this.selectedDay) return;

        const cell = calendarEl.querySelector(
            `.fc-daygrid-day[data-date="${this.selectedDay}"]`,
        );
        cell?.classList.add("fc-day-selected");
    },

    /**
     * Open the task create modal prefilled with the selected day (the daily
     * list's empty state). Same prefill rule as the desktop date click: past
     * dates anchor at midnight, today or later keeps the current time.
     */
    openCreateForSelectedDay() {
        if (!this.selectedDay) return;
        const clicked = dayKeyToDate(this.selectedDay);
        if (!clicked) return;
        const deadline = combineMonthClickDeadline(clicked, new Date());
        wire.$dispatchTo("task-modal", "open-task-modal", {
            taskId: null, // When null, task-modal treats it as create mode
            prefillDeadline: formatForServer(deadline),
        });
    },

    /**
     * Open the task modal for a daily list row's task.
     * @param {string | number | null | undefined} taskId
     */
    openTaskFromDayList(taskId) {
        if (!taskId) return;
        wire.$dispatchTo("task-modal", "open-task-modal", {
            taskId: Number(taskId),
        });
    },

    /**
     * Find the week-view "+N more" badge that owns the open popover. The
     * clicked element is authoritative: mount order cannot distinguish
     * several collision clusters in one column. If FullCalendar replaced the
     * badge during a resize, look inside the day column — never the all-day
     * .fc-daygrid-day, which shares the popover's data-date but is not the
     * badge's source — and pick the badge nearest the recorded inline top.
     */
    resolveWeekMoreLink(date) {
        const saved = this._moreLinkAnchor;
        if (
            saved?.el?.isConnected &&
            saved.el.classList?.contains("fc-timegrid-more-link")
        ) {
            return saved.el;
        }

        if (!date) return null;
        const column = document.querySelector(
            `#task-calendar .fc-timeGridWeek-view .fc-timegrid-col[data-date="${date}"]`,
        );
        const badges = /** @type {HTMLElement[]} */ (Array.from(
            column?.querySelectorAll(".fc-timegrid-more-link") ?? [],
        ));
        if (!badges.length) return null;

        const target = Number.parseFloat(saved?.top ?? "");
        if (!Number.isFinite(target)) return badges[0];

        let best = badges[0];
        let bestDelta = Number.POSITIVE_INFINITY;
        for (const badge of badges) {
            const top = Number.parseFloat(badge.style.top);
            const delta = Number.isFinite(top)
                ? Math.abs(top - target)
                : Number.POSITIVE_INFINITY;
            if (delta < bestDelta) {
                best = badge;
                bestDelta = delta;
            }
        }
        return best;
    },

    /**
     * Keep an open popover aligned to its source while the viewport changes.
     * Month view anchors to the day cell. Week view anchors to the clicked
     * "+N more" badge: a .fc-timegrid-col spans the whole day (its top is the
     * time grid's top, not the badge's row), while the all-day .fc-daygrid-day
     * shares the popover's data-date but is not its source. Coordinates are
     * relative to the popover's offsetParent (.fc-view-harness). The clamp
     * uses the harness's own width — window.innerWidth stays stale under
     * Chrome's device-toolbar emulation and would let the popover overflow.
     */
    repositionOpenPopover() {
        const popover = /** @type {HTMLElement | null} */ (
            document.querySelector("#task-calendar .fc-popover")
        );
        if (!popover) return;

        const parent = popover.offsetParent;
        if (!parent) return;

        const isWeek = this.calendar?.view.type === "timeGridWeek";
        const date = popover.getAttribute("data-date") || this._moreLinkAnchor?.date;
        let anchor;
        if (isWeek) {
            anchor = this.resolveWeekMoreLink(date);
        } else {
            const selector = `#task-calendar [data-date="${date}"].fc-daygrid-day`;
            anchor = date
                ? document.querySelector(selector)
                : (this._moreLinkAnchor?.el?.closest(".fc-daygrid-day") ?? null);
        }
        if (!anchor) {
            this.closeOpenPopover();
            return;
        }

        const parentRect = parent.getBoundingClientRect();
        const anchorRect = anchor.getBoundingClientRect();
        const width = popover.getBoundingClientRect().width;
        const maxLeft = parentRect.width - width - 8;
        const left = Math.max(
            0,
            Math.min(anchorRect.left - parentRect.left, maxLeft),
        );
        // FullCalendar places the popover exactly at the badge's top in week
        // view; month cells need the small 2px offset above the cell.
        const top = isWeek
            ? anchorRect.top - parentRect.top
            : anchorRect.top - parentRect.top - 2;
        popover.style.left = `${left}px`;
        popover.style.top = `${top}px`;
    },

    assertNoMobilePopover() {
        if (!import.meta.env.DEV || !this.isMobile) return;
        if (document.querySelector("#task-calendar .fc-popover")) {
            console.error(
                "[calendar] a popover still exists in the mobile month view",
            );
        }
    },

    closeOpenPopover() {
        const popover = document.querySelector(".fc-popover");
        if (!popover) return;

        const close = /** @type {HTMLElement | null} */ (
            popover.querySelector(".fc-popover-close")
        );
        if (close) {
            close.click();
        }
        // FullCalendar normally removes the node on close; drop any leftover
        // so stale inline coordinates can never affect the new breakpoint.
        if (popover.isConnected) {
            popover.remove();
        }
        this._moreLinkAnchor = null;
        this.assertNoMobilePopover();
    },

    removeCalendarDayClickListener() {
        if (!this._calendarEl || !this._onCalendarDayClick) return;

        this._calendarEl.removeEventListener(
            "click",
            this._onCalendarDayClick,
            true,
        );
        this._onCalendarDayClick = null;
    },

    removeCalendarMouseDownListener() {
        if (!this._calendarEl || !this._onCalendarMouseDown) return;

        this._calendarEl.removeEventListener(
            "mousedown",
            this._onCalendarMouseDown,
            true,
        );
        this._calendarEl = null;
        this._onCalendarMouseDown = null;
    },

    /**
     * Re-attach the loading overlay (x-ref="tableOverlay") as a child of .fc-view-harness
     * (the table body part excluding FullCalendar's toolbar, on which FullCalendar
     * itself applies position:relative).
     * This lets the overlay align precisely with the area excluding the toolbar
     * (prev/next, title, view switch) using only CSS absolute inset-0, without
     * pixel calculations via getBoundingClientRect or ResizeObserver following.
     * FullCalendar may rebuild .fc-view-harness on view switch, so call this
     * at every timing where the harness is (re)generated (after renderCalendar(),
     * at datesSet, etc.). Does nothing if already attached.
     */
    attachOverlayToHarness() {
        const calendarEl = this.$el?.querySelector("#task-calendar");
        const overlayEl = this.$refs?.tableOverlay;
        attachCalendarOverlay(calendarEl, overlayEl);
    },
    /**
     * Watch for toolbar height changes and calendar width changes, and
     * update the header height via the layout module on every change.
     * FullCalendar rebuilds the relevant DOM on view switch, so rewire
     * the observed targets on every call (disconnect → observe).
     * The loading overlay position is handled separately by attachOverlayToHarness()
     * (it follows via CSS absolute inset-0 only), so it is not handled here.
     */
    observeCalendarLayout() {
        const calendarEl = this.$el?.querySelector("#task-calendar");
        if (!calendarEl) return;

        this._layoutResizeObserver?.disconnect();
        this._layoutResizeObserver = createCalendarLayoutObserver(calendarEl);

        // The command surface changes height when the filter bar wraps
        // (640–1279px) or when Clear Filters appears; ask FullCalendar to
        // remeasure instead of computing cell heights here. Only the
        // command surface is observed — watching #calendar-container would
        // loop because updateSize() resizes it.
        this._commandSurfaceResizeObserver?.disconnect();
        this._commandSurfaceResizeObserver =
            createCommandSurfaceUpdateObserver(
                this.$el?.querySelector("#calendar-command-surface"),
                () => {
                    if (!this._destroyed) {
                        this.calendar?.updateSize();
                    }
                },
            );
    },
    /**
     * Show isLoading only when still processing after LOADING_DELAY_MS has elapsed
     */
    startLoading() {
        return this._loadingState.start();
    },

    /**
     * Write the displayed view and period to the URL without adding a
     * history entry (requirements §5.3).
     * @param {object} view - FullCalendar view object (info.view)
     */
    syncUrlFromView(view) {
        const state = calendarUrlState(view.type, view.currentStart);
        const search = buildCalendarSearch(window.location.search, state);
        const next = `${window.location.pathname}${search ? `?${search}` : ""}${window.location.hash}`;
        const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;

        if (next === current) return;

        window.history.replaceState(window.history.state, "", next);
    },

    /**
     * Wraps wire method calls with common handling.
     * @param {Promise<boolean>} promise - Return value of wire.xxx()
     * @param {object} [options]
     * @param {() => void} [options.onFailure] - Extra handling on failure (false or exception), e.g. info.revert()
     */
    async runWireAction(promise, { onFailure } = {}) {
        const stopLoading = this.startLoading();
        try {
            const success = await promise;
            if (!success) {
                onFailure?.();
                this.notifyError(
                    "The operation failed. You may lack the necessary permissions, or the target may no longer exist.",
                );
            }
        } catch {
            onFailure?.();
            this.notifyError(
                "A communication error occurred. Please try again.",
            );
        } finally {
            stopLoading();
        }
    },

    /**
     * Error notification
     */
    notifyError(message) {
        this.errorMessage = message;
        this.$flux.modal("error-notification").show();
    },
    /**
     * Open the right-click context menu
     */
    openContextMenu(jsEvent, event, trigger = null) {
        const props = event.extendedProps || {};
        const triggerBounds = trigger?.getBoundingClientRect();
        this.contextMenu = {
            visible: true,
            // Touch taps pass the bare jsEvent (no trigger element): clamp
            // the tap point the same way as the trigger path so the menu
            // stays inside the viewport — chips live at every cell edge on
            // the narrow month grid. 176px = menu width (w-44); ~128px
            // covers the three-item menu height.
            x: Math.min(
                triggerBounds ? triggerBounds.right : jsEvent.clientX,
                Math.max(0, window.innerWidth - 176),
            ),
            y: Math.min(
                triggerBounds ? triggerBounds.bottom : jsEvent.clientY,
                Math.max(0, window.innerHeight - 128),
            ),
            taskId: event.id,
            isCompleted: !!props.completed,
        };
        if (trigger) {
            requestAnimationFrame(() =>
                this.$refs.contextMenuFirstAction?.focus(),
            );
        }
    },

    closeContextMenu() {
        this.contextMenu.visible = false;
    },
    /**
     * Open the task modal for the context menu's task (the menu's Edit item)
     */
    editTaskFromMenu() {
        const taskId = this.contextMenu.taskId;
        this.closeContextMenu();
        if (!taskId) return;
        wire.$dispatchTo("task-modal", "open-task-modal", {
            taskId: Number(taskId),
        });
    },
    /**
     * Toggle completion
     */
    toggleTaskCompletion() {
        const taskId = this.contextMenu.taskId;
        this.closeContextMenu();
        if (!taskId) return;
        this.runWireAction(wire.toggleTaskCompletion(taskId));
    },
    /**
     * Delete the task
     */
    deleteTaskFromMenu() {
        const taskId = this.contextMenu.taskId;
        this.closeContextMenu();
        if (!taskId) return;
        this.runWireAction(wire.deleteTask(taskId));
    },
    /**
     * Show a message when there are no events
     * @param {boolean} show false when events exist, true when none
     * @returns {void}
     */
    toggleNoEventsMessage(show) {
        const calendarEl = this.$el.querySelector("#task-calendar");
        if (!calendarEl) return;

        const existing = calendarEl.querySelector(".fc-no-events-overlay");
        // Match the copy to the period the calendar is currently showing
        const isWeek = this.calendar?.view.type === "timeGridWeek";
        const period = isWeek ? "week" : "month";

        if (!show) {
            existing?.remove();
            return;
        }

        if (existing) {
            // Refresh the copy when the visible period changed (e.g. week ⇔ month)
            if (existing.dataset.period !== period) {
                existing.dataset.period = period;
                existing.querySelector(".fc-no-events-overlay__title").textContent =
                    `No deadline tasks this ${period}.`;
                existing.querySelector(".fc-no-events-overlay__sub").textContent =
                    `Try a different ${period} or adjust your filters.`;
            }
            return;
        }

        const overlay = document.createElement("div");
        overlay.className = "fc-no-events-overlay";
        overlay.dataset.period = period;
        overlay.innerHTML = /* HTML */ `
            <div class="fc-no-events-overlay__icon">
                <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="28"
                    height="28"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#71717a"
                    stroke-width="1.5"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                >
                    <rect x="3" y="4" width="18" height="18" rx="2" />
                    <path d="M16 2v4M8 2v4M3 10h18" />
                    <line
                        x1="8"
                        y1="15"
                        x2="16"
                        y2="15"
                        stroke-dasharray="2 2"
                    />
                </svg>
            </div>
            <p class="fc-no-events-overlay__title">
                No deadline tasks this ${period}.
            </p>
            <p class="fc-no-events-overlay__sub">
                Try a different ${period} or adjust your filters.
            </p>
        `;
        calendarEl.appendChild(overlay);
    },
    jumpToDate(value) {
        // value is in "2026-06" format
        if (!this.calendar || !value) return;
        const target = value.length === 7 ? value + "-01" : value;
        // In the datesSet fired by this gotoDate, avoid overwriting the date
        // currently shown by flatpickr with currentStart (week start date)
        this._skipDatePickerSync = true;
        this.calendar.gotoDate(target);
    },
});
