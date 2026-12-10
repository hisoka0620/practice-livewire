import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin from "@fullcalendar/interaction";
import timeGridPlugin from "@fullcalendar/timegrid";
import tippy from "tippy.js";
import { formatEventTimeParts, formatTooltipDeadline } from "./date-utils.js";
import { DAILY_PRIORITY_COLORS } from "./daily-list.js";
import { positionMoreOverlayBadge } from "./event-utils.js";

export const MOBILE_CALENDAR_MAX_WIDTH = 639;
// Week-view interaction grid resolution. Deadlines carry minute-level times
// (they can be typed freely in TaskForm), but FullCalendar snaps drag
// positions to the slot grid — whose default equals slotDuration (30
// minutes). A 23:47 deadline dragged in the week view would silently be
// rescheduled to 23:30 or 00:00, so the grid must snap finer instead.
// Shared by drag snapping (snapDuration) and drag-to-create selection
// (resolveSelectionDeadline in calendar.js).
export const WEEK_SNAP_DURATION = "00:05:00";
export const WEEK_SNAP_MS = 5 * 60 * 1000;
// Mobile month view renders one priority dot per event (the dot branch of
// eventContent below) instead of title chips, so the per-day fold cap is
// three dot rows + the "+N more" row. Keep in sync with the dot styles in
// calendar.css (@media (max-width: 639px)) and the mobile daily task list.
export const MOBILE_DOT_MAX_EVENTS = 3;
// Touch-drag activation delay. Cards stay editable on phones (long-press a
// month chip to reschedule), but FullCalendar's short default captures
// plain scroll gestures that begin on a chip as event drags mid-scroll. A
// higher hold threshold keeps scrolling sticky-smooth and makes chip
// dragging an intentional long-press action on touch.
const TOUCH_LONG_PRESS_DELAY_MS = 400;

export function getCalendarHeight(
    width = globalThis.window?.innerWidth ?? 1024,
) {
    // "100%" stretches the grid to the sized container (desktop and tablet),
    // so FullCalendar's fit-based fold and expandRows divide the available
    // height into six equal week rows at any viewport height.
    // "auto" remains mobile-only: the ≤639px container is height: auto
    // (calendar.css) and sizes itself from the dot rows, so a percentage
    // height would have no sized ancestor there. Desktop density at short
    // heights is a CSS concern (max-height media queries in calendar.css),
    // never a JS height branch.
    return width <= MOBILE_CALENDAR_MAX_WIDTH ? "auto" : "100%";
}

export function getDayMaxEvents(
    width = globalThis.window?.innerWidth ?? 1024,
) {
    // Mobile dot rows need a fixed cap because their auto-height grid would
    // otherwise grow to fit every event. At tablet and desktop widths,
    // FullCalendar's fit-based folding keeps events clear of the "+N more" link.
    return width <= MOBILE_CALENDAR_MAX_WIDTH ? 2 : true;
}

export function getDayHeaderFormat() {
    // Three-letter weekday names fit every supported month cell (down to
    // 320px), and the ≤375px tier uppercases them in calendar.css ("SUN").
    // One shared format keeps resize handling in calendar.js a no-op here.
    /** @type {"short"} */
    const weekday = "short";

    return {
        weekday,
    };
}

/**
 * Shared touch-device rule. The primary pointer is a finger (coarse) and
 * the environment cannot hover — the definition the CSS side uses for
 * hiding the ⋮ trigger and the JS side uses to route event taps to the
 * action menu instead of the edit modal. Keep both sides on this string.
 */
export const TOUCH_POINTER_MEDIA_QUERY = "(hover: none) and (pointer: coarse)";

/**
 * Whether the device's primary pointer is a touch finger (see
 * TOUCH_POINTER_MEDIA_QUERY). Evaluated per call so device changes
 * (e.g. a mouse gets attached) are reflected without a reload.
 * @param {{matchMedia?: Function}} [windowRef]
 */
export function isTouchPointer(windowRef = globalThis.window) {
    return Boolean(
        typeof windowRef?.matchMedia === "function" &&
            windowRef.matchMedia(TOUCH_POINTER_MEDIA_QUERY).matches,
    );
}

/**
 * @param {{userTimeZone: string, windowRef?: {matchMedia?: Function}, createTippy?: Function}} options
 */
export function createEventTooltipController({
    userTimeZone,
    windowRef = globalThis.window,
    createTippy = tippy,
}) {
    const mediaQuery =
        typeof windowRef?.matchMedia === "function"
            ? windowRef.matchMedia(TOUCH_POINTER_MEDIA_QUERY)
            : null;
    const mountedEvents = new Set();
    let destroyed = false;

    const destroyTooltip = (info) => {
        const instance = info.el._tippy;
        if (!instance) return;

        instance.destroy();
        if (info.el._tippy === instance) {
            delete info.el._tippy;
        }
    };

    const createTooltip = (info) => {
        const props = info.event.extendedProps;
        const title = escapeHtml(info.event.title || "");
        const priority = escapeHtml(props.priority || "none");
        const status = escapeHtml(props.status || "none");
        const content = /* HTML */ `
            <div style="text-align: left; padding: 4px;">
                <strong>${title}</strong><br />
                <hr style="border-color: #555; margin: 4px 0;" />
                ⏰ Deadline:
                ${formatTooltipDeadline(props.deadline, userTimeZone)}<br />
                🔥 Priority: ${priority}<br />
                📌 Status:
                <span style="color: #fff;">${status}</span>
            </div>
        `;

        info.el._tippy = createTippy(info.el, {
            content,
            allowHTML: true,
            placement: "right-start",
            theme: "dark",
            animation: "scale",
            trigger: "mouseenter focus",
            popperOptions: {
                modifiers: [
                    {
                        name: "flip",
                        options: {
                            fallbackPlacements: ["left-start", "top", "bottom"],
                        },
                    },
                ],
            },
        });
    };

    const syncEvent = (info) => {
        if (destroyed) return;

        if (mediaQuery?.matches) {
            destroyTooltip(info);
        } else if (!info.el._tippy) {
            createTooltip(info);
        }
    };

    const handleMediaQueryChange = () => {
        mountedEvents.forEach(syncEvent);
    };

    if (mediaQuery?.addEventListener) {
        mediaQuery.addEventListener("change", handleMediaQueryChange);
    } else if (mediaQuery?.addListener) {
        mediaQuery.addListener(handleMediaQueryChange);
    }

    return {
        mount(info) {
            if (destroyed) return;
            mountedEvents.add(info);
            syncEvent(info);
        },
        unmount(info) {
            mountedEvents.delete(info);
            destroyTooltip(info);
        },
        destroy() {
            if (destroyed) return;
            destroyed = true;

            if (mediaQuery?.removeEventListener) {
                mediaQuery.removeEventListener("change", handleMediaQueryChange);
            } else if (mediaQuery?.removeListener) {
                mediaQuery.removeListener(handleMediaQueryChange);
            }

            mountedEvents.forEach(destroyTooltip);
            mountedEvents.clear();
        },
    };
}

function escapeHtml(value) {
    return String(value ?? "").replace(
        /[&<>"']/g,
        (character) =>
            ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#039;",
            })[character],
    );
}

/**
 * @param {import("@fullcalendar/core").EventApi} firstEvent
 * @param {import("@fullcalendar/core").EventApi} secondEvent
 */
function compareCalendarEvents(firstEvent, secondEvent) {
    const getPriorityRank = (priority) => {
        if (priority === "high") return 3;
        if (priority === "medium") return 2;
        if (priority === "low") return 1;
        return 0;
    };

    const firstRank = getPriorityRank(firstEvent.extendedProps.priority);
    const secondRank = getPriorityRank(secondEvent.extendedProps.priority);

    if (firstRank !== secondRank) {
        return secondRank - firstRank;
    }

    const getDeadlineTimestamp = (deadline) => {
        if (deadline === null) return 0;
        if (typeof deadline === "string" || typeof deadline === "number") {
            return new Date(deadline).getTime();
        }
        return Number.NaN;
    };

    const firstDeadline = getDeadlineTimestamp(
        firstEvent.extendedProps.deadline,
    );
    const secondDeadline = getDeadlineTimestamp(
        secondEvent.extendedProps.deadline,
    );

    return firstDeadline - secondDeadline;
}

/**
 * @returns {import("@fullcalendar/core").CalendarOptions}
 */
export function createCalendarOptions({
    userTimeZone,
    onEventDrop,
    onDateClick,
    onDatesSet,
    onEventClick,
    onEventContextMenu,
    // Tracks the most recently mounted "+N more" link so a resize can
    // reposition its popover even if the popover has no usable data-date.
    onMoreLinkDidMount = null,
    // Captures the exact "+N more" badge the user clicked before FullCalendar
    // opens its popover. Unlike moreLinkDidMount (which fires for every badge
    // in mount order), this is the only reliable anchor when a week column
    // has several collision clusters. Must still return "popover" so the
    // native popover stays in charge of opening/closing.
    onMoreLinkClick = null,
    // Week-view drag-to-select creation (timeGridWeek is selectable; a
    // click-like selection also flows through here instead of dateClick).
    // Null default: month-only callers leave the option unset.
    onSelect = null,
    // Comes from the persisted view preference in calendar.js. Must be a
    // destructured parameter returned below — a hardcoded "dayGridMonth" here
    // silently ignored the caller's value and reset reloads back to month.
    initialView = "dayGridMonth",
    // Comes from the restored last displayed period in calendar.js (null on a
    // first visit or after cleared storage). FullCalendar would otherwise
    // always anchor the initial view on today, losing the browsed period.
    initialDate = null,
    eventTooltipController = null,
    // Returns whether the mobile month view should render priority dots
    // instead of title chips (calendar.js passes () => this.isMobile, read
    // per event render so a resize re-renders without rebuilding options).
    isMobileEventRendering = null,
}) {
    /** @type {{ weekday: "short"; month: "short"; day: "numeric" }} */
    const weekDayHeaderFormat = {
        weekday: "short",
        month: "short",
        day: "numeric",
    };
    /** @type {false} */
    const headerToolbar = false;

    return {
        plugins: [dayGridPlugin, timeGridPlugin, interactionPlugin],
        timeZone: "local",
        firstDay: 0,
        initialView,
        // The command bar (navigation, period picker, view toggle, filters)
        // is app-owned markup (x-calendar.toolbar) wired to prev()/next()/
        // today()/changeView() in calendar.js. FullCalendar's built-in
        // toolbar is disabled so the card renders one Flux-styled bar instead
        // of two stacked toolbars.
        headerToolbar,
        views: {
            timeGridWeek: {
                // All-day tasks render in the all-day slot above the time
                // axis (§4.7); timed deadlines render as chips below it.
                allDaySlot: true,
                // Chips are instant deadlines: the top-level
                // defaultTimedEventDuration (the smallest renderable value)
                // keeps chips at this height. 22px gives the single-row
                // content (dot | time | title | ⋮) a few px of vertical
                // breathing room instead of a flush fit at 16px. Deadlines
                // closer than ~35 grid minutes overlap at this height and
                // render side by side (see slotEventOverlap).
                eventMinHeight: 22,
                // Chips are 16px tall, which FullCalendar classifies as "short"
                // (default eventShortHeight: 30) — that classification appends
                // a " − " suffix to the time text and shrinks the title font,
                // pushing the single-row content out of the chip. Disable it.
                eventShortHeight: 0,
                // Overlapping short windows are laid out side by side, keeping
                // every chip readable instead of the default broad cards that
                // cover half of each other.
                slotEventOverlap: false,
                // Unlike the month grid (which shows date numbers inside cells),
                // the week view headers are the only place carrying the date.
                dayHeaderFormat: weekDayHeaderFormat,
                // Vertical line at the current time (timeGrid views only).
                nowIndicator: true,
                // Minute-level snap for drag rescheduling (see WEEK_SNAP_DURATION).
                snapDuration: WEEK_SNAP_DURATION,
                // Drag-to-create on the empty grid: a selection (with the
                // selectMirror preview) opens the task modal with the
                // deadline prefilled by the onSelect handler in calendar.js.
                // Month creation stays click-based (dateClick), so `selectable`
                // stays scoped to this view. Every empty-slot click here also
                // fires `select`, so calendar.js must not dispatch from
                // dateClick in this view or the modal would open twice.
                selectable: true,
                selectMirror: true,
            },
        },
        events: [],
        editable: true,
        // Timed deadline events are sent with `end: null` and get their duration
        // defaulted here. It must stay above zero (zero-length ranges are dropped
        // by range slicing) and below eventMinHeight / the slot scale so week-view
        // chips are sized by eventMinHeight with no empty band below the
        // single-row content. This MUST be a top-level option: the duration is
        // baked into the event store when `end: null` events are normalized
        // (before any view switch), so a views.timeGridWeek override is silently
        // ignored. Month view is unaffected — its chips are content-sized rows.
        defaultTimedEventDuration: "00:01:00",
        eventStartEditable: true,
        eventDurationEditable: false,
        // Applies to chip dragging and (the week view's) selection alike; see
        // TOUCH_LONG_PRESS_DELAY_MS.
        longPressDelay: TOUCH_LONG_PRESS_DELAY_MS,
        eventDrop: onEventDrop,
        dateClick: onDateClick,
        datesSet: onDatesSet,
        // Fires only in the selectable view (timeGridWeek): month creation
        // stays on dateClick (see the comment in views.timeGridWeek).
        ...(onSelect ? { select: onSelect } : {}),
        eventClick: onEventClick,
        eventDisplay: "block",
        height: getCalendarHeight(),
        // Always render six week rows so the fixed calendar container divides
        // its height by a constant row count: every day cell gets the same
        // height regardless of the month, no intra-calendar scrolling, and no
        // row-stretch jumps when navigating between five- and six-row months.
        fixedWeekCount: true,
        expandRows: true,
        // Restores the last browsed period (null → FullCalendar's today anchor).
        ...(initialDate ? { initialDate } : {}),
        dayHeaderFormat: getDayHeaderFormat(),
        dayMaxEvents: getDayMaxEvents(),
        eventMaxStack: 2,
        moreLinkClick: (info) => {
            if (typeof onMoreLinkClick === "function") {
                onMoreLinkClick(info);
            }
            return "popover";
        },
        // The <span> keeps " more" in the DOM so a CSS media query can hide it on
        // narrow screens without relying on FullCalendar rebuilding the content
        // after a resize. An object of { html: ... } is required because string
        // content from the callback is rendered as escaped text, not HTML.
        moreLinkContent: (args) => ({
            html: `+${args.num}<span class="fc-more-link-label"> more</span>`,
        }),
        // Placement only: the badge is an intentional overlay on the right
        // chip at the row's right edge; the re-assert pass recomputed by the
        // badge observer wired in calendar.js is needed because this
        // mount-only hook does not re-run when FullCalendar patches the link
        // in place (there is no moreLinkDidUpdate hook).
        moreLinkDidMount: (info) => {
            positionMoreOverlayBadge(info.el);
            if (typeof onMoreLinkDidMount === "function") {
                onMoreLinkDidMount(info);
            }
        },
        eventOrder: compareCalendarEvents,
        eventOrderStrict: true,
        eventContent: (arg) => {
            const props = arg.event.extendedProps || {};
            const rawPriority = String(props.priority ?? "").toLowerCase();
            const rawStatus = String(props.status ?? "").toLowerCase();
            const title = escapeHtml(arg.event.title || "");
            const priority = {
                color: DAILY_PRIORITY_COLORS[rawPriority] ||
                    DAILY_PRIORITY_COLORS.low,
            };
            // The chip carries its information in three channels: the priority
            // lives on the left color band, the deadline status surfaces as a
            // tinted RING around the neutral chip fill (calendar.css keys a
            // `:has(.fc-status--*)` on this class — month uses the border, the
            // 16px week chip an inset box-shadow), and a completed task fades
            // out with a strikethrough title and a gray ring keyed on the
            // fc-event-completed class below (calendar.css owns the visuals).
            // Kebab-case the space-separated statuses ("due soon" → "due-soon").
            const statusClass = ["overdue", "due soon", "in progress"].includes(
                rawStatus,
            )
                ? ` fc-status--${rawStatus.replace(" ", "-")}`
                : "";
            const completedClass = props.completed
                ? " fc-event-completed"
                : "";
            // All-day tasks show "All day" instead of a clock time: their
            // deadline is a date, and the stored 00:00 is not a real instant
            // (§4.4/§6.4).
            const timeParts = props.isAllDay
                ? { value: "All day", meridiem: "" }
                : formatEventTimeParts(props.deadline, userTimeZone);
            // The meridiem is a separate node so the week view can drop it
            // (then the whole time) via container queries as the lane narrows.
            // It keeps the leading space: hiding the span removes both at once.
            const timeHtml = timeParts.value
                ? `<span class="fc-event-time-value">${timeParts.value}</span>` +
                  (timeParts.meridiem
                      ? `<span class="fc-event-time-meridiem"> ${timeParts.meridiem}</span>`
                      : "")
                : "";

            // Mobile month view: one priority dot per event (up to
            // MOBILE_DOT_MAX_EVENTS rows + the "+N more" row). The dot markup
            // reuses the chip's fc-event-time / fc-event-title nodes inside a
            // visually hidden wrapper so the "+N more" popover keeps readable
            // rows (calendar.css un-hides them there and hides them in day
            // cells — the mobile daily task list carries the details).
            if (
                typeof isMobileEventRendering === "function" &&
                isMobileEventRendering()
            ) {
                return {
                    html: /* HTML */ `
                        <div class="fc-dot-event${statusClass}${completedClass}">
                            <span
                                class="fc-priority-dot"
                                style="background:${priority.color};"
                            ></span>
                            <span class="fc-dot-event-text"
                                ><span class="fc-event-time">${timeHtml}</span
                                ><span class="fc-event-title">${title}</span
                            ></span>
                        </div>
                    `,
                };
            }

            return {
                html: /* HTML */ `
                    <div class="fc-custom-event${statusClass}${completedClass}">
                        <span
                            class="fc-priority-band"
                            style="background:${priority.color};"
                        ></span>
                        <div class="fc-event-content">
                            <div class="fc-event-time">${timeHtml}</div>
                            <div class="fc-event-title">${title}</div>
                        </div>
                        <button
                            class="fc-event-actions-trigger"
                            type="button"
                            aria-label="Actions for ${title}"
                        >
                            <span aria-hidden="true">&#8942;</span>
                        </button>
                    </div>
                `,
            };
        },
        eventDidMount: (info) => {
            info.el.addEventListener("contextmenu", (jsEvent) => {
                jsEvent.preventDefault();
                onEventContextMenu(jsEvent, info.event);
            });
            eventTooltipController?.mount(info);
        },
        eventWillUnmount: (info) => {
            eventTooltipController?.unmount(info);
        },
    };
}
