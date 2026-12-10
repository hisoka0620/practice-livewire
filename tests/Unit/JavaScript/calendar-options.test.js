import assert from "node:assert/strict";
import test from "node:test";
import {
    createCalendarOptions,
    createEventTooltipController,
    getCalendarHeight,
    getDayHeaderFormat,
    getDayMaxEvents,
    isTouchPointer,
    MOBILE_DOT_MAX_EVENTS,
    TOUCH_POINTER_MEDIA_QUERY,
} from "../../../resources/js/calendar/options.js";

function setGlobalWindow(value) {
    if (value === undefined) {
        delete globalThis.window;
        return;
    }

    Object.defineProperty(globalThis, "window", {
        configurable: true,
        writable: true,
        value,
    });
}

function invoke(callback, ...args) {
    if (typeof callback !== "function") {
        throw new Error("Expected a callable FullCalendar option.");
    }

    return Reflect.apply(callback, undefined, args);
}

test("uses a numeric month event cap only below 640px", () => {
    assert.equal(getDayMaxEvents(639), 2);
    assert.equal(getDayMaxEvents(640), true);
    assert.equal(getDayMaxEvents(1024), true);
    assert.equal(getDayMaxEvents(1200), true);
});

// Mobile month view folds at three dot rows + the "+N more" row (applied by
// calendar.js syncResponsiveView through setOption).
test("caps the mobile dot view at three dot rows", () => {
    assert.equal(MOBILE_DOT_MAX_EVENTS, 3);
});

test("uses auto calendar height only on mobile widths", () => {
    assert.equal(getCalendarHeight(390), "auto");
    assert.equal(getCalendarHeight(639), "auto");
    // Tablet and desktop always stretch the grid over the sized container so
    // all six week rows share one height, at every viewport height.
    assert.equal(getCalendarHeight(640), "100%");
    assert.equal(getCalendarHeight(1024), "100%");
    assert.equal(getCalendarHeight(1200), "100%");
});

test("uses short weekday labels at every width", () => {
    // The format no longer depends on the viewport; the ≤375px difference is
    // uppercase styling in calendar.css, not a different FullCalendar format.
    assert.deepEqual(getDayHeaderFormat(), { weekday: "short" });
});

test("detects the touch pointer through the shared media query", () => {
    // The shared rule is the single source both the CSS (hiding the ⋮
    // trigger) and the JS (routing event taps to the action menu) use
    assert.equal(TOUCH_POINTER_MEDIA_QUERY, "(hover: none) and (pointer: coarse)");

    const touchWindow = {
        matchMedia(query) {
            assert.equal(query, TOUCH_POINTER_MEDIA_QUERY);
            return { matches: true };
        },
    };
    assert.equal(isTouchPointer(touchWindow), true);

    const mouseWindow = {
        matchMedia() {
            return { matches: false };
        },
    };
    assert.equal(isTouchPointer(mouseWindow), false);

    // No matchMedia (old browsers, bare test stubs): treated as a mouse
    assert.equal(isTouchPointer({}), false);
    assert.equal(isTouchPointer(), false);
});

/** @returns {any} */
function createMediaQuery(matches) {
    const listeners = new Set();

    return {
        matches,
        addEventListener(_type, listener) {
            listeners.add(listener);
        },
        removeEventListener(_type, listener) {
            listeners.delete(listener);
        },
        setMatches(value) {
            this.matches = value;
            listeners.forEach((listener) => listener({ matches: value }));
        },
        get listenerCount() {
            return listeners.size;
        },
    };
}

/** @returns {any} */
function createTooltipEvent() {
    return {
        el: {},
        event: {
            title: "Tooltip test task",
            extendedProps: {
                deadline: "2026-10-01T15:30:00.000Z",
                priority: "high",
                status: "incomplete",
            },
        },
    };
}

test("syncs mounted event tooltips as the input environment changes", () => {
    const mediaQuery = createMediaQuery(false);
    const tooltipCalls = [];
    const controller = createEventTooltipController({
        userTimeZone: "America/Los_Angeles",
        windowRef: {
            matchMedia(query) {
                assert.equal(query, "(hover: none) and (pointer: coarse)");
                return mediaQuery;
            },
        },
        createTippy(element) {
            const instance = {
                destroyCount: 0,
                destroy() {
                    this.destroyCount++;
                },
            };
            tooltipCalls.push({ element, instance });
            return instance;
        },
    });
    const eventInfo = createTooltipEvent();

    controller.mount(eventInfo);
    controller.mount(eventInfo);
    assert.equal(tooltipCalls.length, 1);
    assert.ok(eventInfo.el._tippy);

    mediaQuery.setMatches(true);
    assert.equal(tooltipCalls[0].instance.destroyCount, 1);
    assert.equal(eventInfo.el._tippy, undefined);

    const eventAddedOnTouch = createTooltipEvent();
    controller.mount(eventAddedOnTouch);
    assert.equal(tooltipCalls.length, 1);
    assert.equal(eventAddedOnTouch.el._tippy, undefined);

    mediaQuery.setMatches(false);
    assert.equal(tooltipCalls.length, 3);
    assert.ok(eventInfo.el._tippy);
    assert.ok(eventAddedOnTouch.el._tippy);

    controller.unmount(eventInfo);
    assert.equal(tooltipCalls[1].instance.destroyCount, 1);
    assert.equal(eventInfo.el._tippy, undefined);

    controller.destroy();
    assert.equal(tooltipCalls[2].instance.destroyCount, 1);
    assert.equal(eventAddedOnTouch.el._tippy, undefined);
    assert.equal(mediaQuery.listenerCount, 0);
});

test("removes input listeners on destroy and falls back without matchMedia", () => {
    const mediaQuery = createMediaQuery(true);
    const controller = createEventTooltipController({
        userTimeZone: "America/Los_Angeles",
        windowRef: { matchMedia: () => mediaQuery },
        createTippy() {
            assert.fail("touch-first input should not create a tooltip");
        },
    });

    assert.equal(mediaQuery.listenerCount, 1);
    controller.destroy();
    assert.equal(mediaQuery.listenerCount, 0);

    let fallbackCreated = false;
    const fallbackController = createEventTooltipController({
        userTimeZone: "America/Los_Angeles",
        windowRef: {},
        createTippy(element) {
            fallbackCreated = true;
            return { destroy() { delete element._tippy; } };
        },
    });
    const eventInfo = createTooltipEvent();
    fallbackController.mount(eventInfo);
    assert.equal(fallbackCreated, true);
    fallbackController.destroy();
});

test("uses the shared screen rule for initial calendar options", () => {
    const previousWindow = globalThis.window;
    setGlobalWindow({ innerWidth: 1200, innerHeight: 640 });

    const options = createCalendarOptions({
        userTimeZone: "America/Los_Angeles",
        onEventDrop() {},
        onDateClick() {},
        onDatesSet() {},
        onEventClick() {},
        onEventContextMenu() {},
    });

    if (previousWindow === undefined) {
        setGlobalWindow(undefined);
    } else {
        setGlobalWindow(previousWindow);
    }

    assert.equal(options.dayMaxEvents, true);
    // A short desktop viewport no longer falls back to content height: the
    // CSS max-height tiers own density, so the rows stay equal.
    assert.equal(options.height, "100%");
    assert.equal(options.firstDay, 0);
    assert.deepEqual(options.dayHeaderFormat, { weekday: "short" });
});

test("fixes the month grid to six week rows", () => {
    const options = createCalendarOptions({
        userTimeZone: "America/Los_Angeles",
        onEventDrop() {},
        onDateClick() {},
        onDatesSet() {},
        onEventClick() {},
        onEventContextMenu() {},
    });

    // Six equal rows use all available height while preserving a stable month
    // layout and letting the page scroll below the minimum cell height.
    assert.equal(options.fixedWeekCount, true);
    assert.equal(options.expandRows, true);
});

test("uses short weekday labels in initial options on narrow screens", () => {
    const previousWindow = globalThis.window;
    setGlobalWindow({ innerWidth: 375, innerHeight: 768 });

    const options = createCalendarOptions({
        userTimeZone: "America/Los_Angeles",
        onEventDrop() {},
        onDateClick() {},
        onDatesSet() {},
        onEventClick() {},
        onEventContextMenu() {},
    });

    if (previousWindow === undefined) {
        setGlobalWindow(undefined);
    } else {
        setGlobalWindow(previousWindow);
    }

    assert.deepEqual(options.dayHeaderFormat, { weekday: "short" });
});

test("tailors the week view for compact, readable deadline chips", () => {
    const options = createCalendarOptions({
        userTimeZone: "America/Los_Angeles",
        onEventDrop() {},
        onDateClick() {},
        onDatesSet() {},
        onEventClick() {},
        onEventContextMenu() {},
    });
    const week = options.views?.timeGridWeek;

    // All-day tasks render in the slot above the time axis (§4.7).
    assert.equal(week.allDaySlot, true);
    assert.equal(week.eventMinHeight, 22);
    // 22px tall chips must not be classified as "short" (default 30): the
    // short treatment appends a " − " suffix to the time text, pushing the
    // single-row content out of the chip. Zero disables the classification.
    assert.equal(week.eventShortHeight, 0);
    // Near-simultaneous deadlines split into columns instead of covering
    // each other's halves.
    assert.equal(week.slotEventOverlap, false);
    // Week headers carry the date that the month grid shows inside cells.
    assert.deepEqual(week.dayHeaderFormat, {
        weekday: "short",
        month: "short",
        day: "numeric",
    });
    assert.equal(week.nowIndicator, true);
    // Hourly slot ticks (30 min) must not round dragged deadlines: a
    // 23:47 deadline dropped in the week grid kept rescheduling to
    // 23:30 / 00:00 with the default snap grid (slotDuration).
    assert.equal(week.snapDuration, "00:05:00");
    // Drag-to-create lives in the week view only, with a live mirror of the
    // pending selection; the month grid keeps its click-based creation.
    assert.equal(week.selectable, true);
    assert.equal(week.selectMirror, true);
    assert.equal(options.selectable, undefined);
    assert.equal(options.select, undefined);
});

test("wires the week-view selection into the calendar options", () => {
    const onSelect = () => {};
    const options = createCalendarOptions({
        userTimeZone: "America/Los_Angeles",
        onEventDrop() {},
        onDateClick() {},
        onDatesSet() {},
        onEventClick() {},
        onEventContextMenu() {},
        onSelect,
    });

    assert.equal(options.select, onSelect);
});

test("creates calendar options with Alpine-owned interaction callbacks", () => {
    const callbacks = {
        onEventDrop() {},
        onDateClick() {},
        onDatesSet() {},
        onEventClick() {},
        onEventContextMenu() {},
    };
    const options = createCalendarOptions({
        userTimeZone: "America/Los_Angeles",
        ...callbacks,
    });

    assert.equal(options.timeZone, "local");
    assert.equal(options.initialView, "dayGridMonth");
    // Instant deadlines: the smallest sane duration keeps week chips at
    // eventMinHeight (zero is not renderable), normalized calendar-wide
    // before any view switch, so the value must live at the top level.
    assert.equal(options.defaultTimedEventDuration, "00:01:00");
    assert.equal(options.eventDrop, callbacks.onEventDrop);
    assert.equal(options.dateClick, callbacks.onDateClick);
    assert.equal(options.datesSet, callbacks.onDatesSet);
    assert.equal(options.eventClick, callbacks.onEventClick);
    assert.equal(options.eventDurationEditable, false);
    // Touch: chip dragging stays reachable via long press, but the short
    // default captured page scrolls that began on a chip as drags.
    assert.equal(options.longPressDelay, 400);
});

// A hardcoded initialView: "dayGridMonth" in createCalendarOptions once
// ignored the caller's persisted preference, so every reload reset the
// calendar back to the month grid. This guards that wiring.
test("honors the provided initial view over the month default", () => {
    const base = {
        userTimeZone: "America/Los_Angeles",
        onEventDrop() {},
        onDateClick() {},
        onDatesSet() {},
        onEventClick() {},
        onEventContextMenu() {},
    };

    const week = createCalendarOptions({
        ...base,
        initialView: "timeGridWeek",
    });
    assert.equal(week.initialView, "timeGridWeek");

    const month = createCalendarOptions(base);
    assert.equal(month.initialView, "dayGridMonth");
});

// Reloads must reopen the period in the URL (calendar.js passes the parsed
// `date` parameter as initialDate), not always anchor on today.
test("honors the restored displayed period as the initial date", () => {
    const base = {
        userTimeZone: "America/Los_Angeles",
        onEventDrop() {},
        onDateClick() {},
        onDatesSet() {},
        onEventClick() {},
        onEventContextMenu() {},
    };
    const anchor = new Date("2026-06-01T00:00:00.000Z");

    assert.equal(
        createCalendarOptions({ ...base, initialDate: anchor }).initialDate,
        anchor,
    );
    // A first visit (no stored period) leaves FullCalendar's today anchor
    assert.equal(createCalendarOptions(base).initialDate, undefined);
});

test("preserves event ordering and escaped event markup", () => {
    const options = createCalendarOptions({
        userTimeZone: "America/Los_Angeles",
        onEventDrop() {},
        onDateClick() {},
        onDatesSet() {},
        onEventClick() {},
        onEventContextMenu() {},
    });
    const event = (priority, deadline) => ({
        extendedProps: { priority, deadline },
    });

    assert.ok(
        invoke(options.eventOrder,
            event("high", "2026-10-01T15:30:00.000Z"),
            event("low", "2026-10-01T14:30:00.000Z"),
        ) < 0,
    );
    assert.ok(
        invoke(options.eventOrder,
            event("medium", "2026-10-01T14:30:00.000Z"),
            event("medium", "2026-10-01T15:30:00.000Z"),
        ) < 0,
    );

    const content = invoke(options.eventContent, {
        event: {
            title: "<Task>",
            extendedProps: {
                deadline: "2026-10-01T15:30:00.000Z",
                priority: "high",
            },
        },
    });

    assert.match(
        content.html,
        /<div class="fc-event-time"><span class="fc-event-time-value">8:30<\/span><span class="fc-event-time-meridiem"> AM<\/span><\/div>/,
    );
    assert.match(content.html, /&lt;Task&gt;/);
    assert.match(content.html, /background:var\(--color-priority-high\)/);

    // A missing deadline renders an empty time node instead of "Invalid Date"
    const noDeadlineContent = invoke(options.eventContent, {
        event: {
            title: "No deadline",
            extendedProps: { deadline: null, priority: "low" },
        },
    });
    assert.match(
        noDeadlineContent.html,
        /<div class="fc-event-time"><\/div>/,
    );

    // All-day tasks show "All day" instead of a clock time: the stored 00:00
    // is a calendar date, not an instant (§6.4).
    const allDayContent = invoke(options.eventContent, {
        event: {
            title: "All day task",
            extendedProps: {
                deadline: "2026-09-29T15:00:00.000Z",
                priority: "low",
                isAllDay: true,
            },
        },
    });
    assert.match(
        allDayContent.html,
        /<div class="fc-event-time"><span class="fc-event-time-value">All day<\/span><\/div>/,
    );
});

// The chip carries its information in three channels: the priority color band
// on the left edge, the deadline status tag the ring rules key on (a
// `fc-status--*` class on the content root — calendar.css turns it into a
// tinted ring; completed chips are tagged by the fade-out class instead and
// calendar.css keys their gray ring on that), and the completed fade-out.
// This pins the markup contract.
test("tags overdue, due-soon, and in-progress chips with their status class", () => {
    const options = createCalendarOptions({
        userTimeZone: "America/Los_Angeles",
        onEventDrop() {},
        onDateClick() {},
        onDatesSet() {},
        onEventClick() {},
        onEventContextMenu() {},
    });
    const content = (props) =>
        invoke(options.eventContent, {
            event: {
                title: "Task",
                extendedProps: {
                    deadline: "2026-10-01T15:30:00.000Z",
                    ...props,
                },
            },
        }).html;

    const overdue = content({
        priority: "high",
        status: "overdue",
        isOverdue: true,
    });
    assert.match(overdue, /class="fc-custom-event fc-status--overdue"/);
    assert.doesNotMatch(overdue, /fc-event-completed/);

    const dueSoon = content({ priority: "low", status: "due soon" });
    assert.match(dueSoon, /class="fc-custom-event fc-status--due-soon"/);

    const inProgress = content({ priority: "medium", status: "in progress" });
    assert.match(inProgress, /class="fc-custom-event fc-status--in-progress"/);

    // A completed chip is tagged by the fade-out class only: no status class,
    // no ring (calendar.css keeps it muted instead).
    const completed = content({
        priority: "medium",
        status: "completed",
        completed: true,
    });
    assert.match(completed, /class="fc-custom-event fc-event-completed"/);
    assert.doesNotMatch(completed, /fc-status--/);

    // An unknown status stays classless rather than emitting a bogus tag
    const unknown = content({ priority: "medium", status: "meh" });
    assert.match(unknown, /class="fc-custom-event"/);
    assert.doesNotMatch(unknown, /fc-status--/);
});

// FullCalendar renders string content as escaped text, so any markup must be
// returned via the { html: ... } object form for the media query to apply.
test("returns more link content as an HTML object, not escaped text", () => {
    const options = createCalendarOptions({
        userTimeZone: "America/Los_Angeles",
        onEventDrop() {},
        onDateClick() {},
        onDatesSet() {},
        onEventClick() {},
        onEventContextMenu() {},
    });

    const content = invoke(options.moreLinkContent, { num: 5 });

    assert.equal(typeof content, "object");
    assert.equal(
        content.html,
        '+5<span class="fc-more-link-label"> more</span>',
    );
});

// FullCalendar's timeGridWeek more-link stretches across the visible event
// area when eventMaxStack collapses the overflow. The moreLinkDidMount hook
// must reposition it as a compact badge that shares the chip row: keep the
// inline `top` (the collision-slot anchor that keeps separate collision
// clusters' badges apart) and clear only the inline `bottom` stretch. The
// badge is an intentional overlay on the right-hand chip — no chip geometry
// is touched here or in refreshMoreOverlayBadges, which the badge observer
// re-runs after every in-place patch.
test("repositions the week view more-link as a chip-row overlay badge", () => {
    const options = createCalendarOptions({
        userTimeZone: "America/Los_Angeles",
        onEventDrop() {},
        onDateClick() {},
        onDatesSet() {},
        onEventClick() {},
        onEventContextMenu() {},
    });

    assert.equal(typeof options.moreLinkDidMount, "function");

    const harness = { style: { right: "0%" } };
    const chip = {
        style: {},
        closest(selector) {
            return selector === ".fc-timegrid-event-harness" ? harness : null;
        },
        getBoundingClientRect() {
            // Right-lane chip under the badge (badge rect: left 120..148)
            return { left: 74, right: 148, top: 100, bottom: 122, width: 74, height: 22 };
        },
    };
    /** @type {any} */
    const el = {
        style: {
            top: "575px",
            bottom: "573px",
            position: "",
            right: "",
            left: "",
            height: "",
            width: "",
            removeProperty(prop) {
                delete this[prop];
            },
        },
        closest(selector) {
            return selector === ".fc-timeGridWeek-view" ? this : null;
        },
        parentElement: {
            querySelectorAll(selector) {
                return selector === ".fc-timegrid-event" ? [chip] : [];
            },
        },
        getBoundingClientRect() {
            return { left: 120, right: 148, top: 100, bottom: 122, width: 28, height: 22 };
        },
    };

    invoke(options.moreLinkDidMount, { el });

    assert.equal(el.style.position, "absolute");
    // The inline top is FullCalendar's collision-slot anchor: it must survive
    assert.equal(el.style.top, "575px");
    assert.equal(el.style.bottom, undefined);
    assert.equal(el.style.right, "0");
    assert.equal(el.style.left, "auto");
    // The badge height is CSS-owned (22px chip row in calendar.css): the JS
    // must not write an inline height that would beat that rule
    assert.equal(el.style.height, "");
    assert.equal(el.style.width, "auto");
    // The badge is an intentional overlay — no chip geometry is touched
    assert.equal(harness.style.right, "0%");
});

test("does not reposition the month view more-link", () => {
    const options = createCalendarOptions({
        userTimeZone: "America/Los_Angeles",
        onEventDrop() {},
        onDateClick() {},
        onDatesSet() {},
        onEventClick() {},
        onEventContextMenu() {},
    });

    assert.equal(typeof options.moreLinkDidMount, "function");

    /** @type {any} */
    const el = {
        style: {
            top: "550px",
            bottom: "530px",
            position: "",
            right: "",
            left: "",
            height: "",
            width: "",
            removeProperty(prop) {
                delete this[prop];
            },
        },
        closest() {
            return null;
        },
    };

    invoke(options.moreLinkDidMount, { el });

    assert.equal(el.style.top, "550px");
    assert.equal(el.style.bottom, "530px");
    assert.equal(el.style.position, "");
});

test("notifies the host when a more link mounts", () => {
    /** @type {any[]} */
    const seen = [];
    const options = createCalendarOptions({
        userTimeZone: "America/Los_Angeles",
        onEventDrop() {},
        onDateClick() {},
        onDatesSet() {},
        onEventClick() {},
        onEventContextMenu() {},
        onMoreLinkDidMount: (info) => seen.push(info),
    });

    /** @type {any} */
    const el = {
        style: {
            top: "550px",
            bottom: "530px",
            position: "",
            right: "",
            left: "",
            height: "",
            width: "",
            removeProperty(prop) {
                delete this[prop];
            },
        },
        closest() {
            return null;
        },
    };
    const date = new Date("2026-10-03T10:00:00Z");

    invoke(options.moreLinkDidMount, { el, date });

    assert.equal(seen.length, 1);
    assert.equal(seen[0].el, el);
    assert.equal(seen[0].date, date);
});

test("notifies the host of the clicked more link and keeps the popover action", () => {
    /** @type {any[]} */
    const seen = [];
    const options = createCalendarOptions({
        userTimeZone: "America/Los_Angeles",
        onEventDrop() {},
        onDateClick() {},
        onDatesSet() {},
        onEventClick() {},
        onEventContextMenu() {},
        onMoreLinkClick: (info) => seen.push(info),
    });

    /** @type {any} */
    const info = { el: {}, date: new Date("2026-10-03T10:00:00Z") };
    assert.equal(invoke(options.moreLinkClick, info), "popover");
    assert.equal(seen.length, 1);
    assert.equal(seen[0], info);

    const plain = createCalendarOptions({
        userTimeZone: "America/Los_Angeles",
        onEventDrop() {},
        onDateClick() {},
        onDatesSet() {},
        onEventClick() {},
        onEventContextMenu() {},
    });
    assert.equal(invoke(plain.moreLinkClick, info), "popover");
});

// Mobile month view renders one priority dot per event. The dot markup must
// stay an { html: ... } object (string content is escaped text) and must
// reuse the chip's time/title node classes so the "+N more" popover keeps
// readable rows (calendar.css hides the wrapper in day cells, un-hides it
// in the popover). The getter is read per render so a resize re-renders
// without rebuilding the options object.
test("renders the mobile month view as priority dots", () => {
    const options = createCalendarOptions({
        userTimeZone: "America/Los_Angeles",
        onEventDrop() {},
        onDateClick() {},
        onDatesSet() {},
        onEventClick() {},
        onEventContextMenu() {},
        isMobileEventRendering: () => true,
    });

    const content = invoke(options.eventContent, {
        event: {
            title: "<Task>",
            extendedProps: {
                deadline: "2026-10-01T15:30:00.000Z",
                priority: "high",
            },
        },
    });

    assert.equal(typeof content, "object");
    assert.match(content.html, /class="fc-dot-event"/);
    assert.match(
        content.html,
        /<span\s+class="fc-priority-dot"\s+style="background:var\(--color-priority-high\);"\s+><\/span>/,
    );
    // The popover-visible nodes keep the chip's class contract
    assert.match(content.html, /class="fc-event-title">&lt;Task&gt;<\/span\s*>/);
    assert.match(
        content.html,
        /class="fc-event-time"><span class="fc-event-time-value">8:30<\/span><span class="fc-event-time-meridiem"> AM<\/span>/,
    );

    // Status and completed tags ride the dot root like on the chip root
    const completed = invoke(options.eventContent, {
        event: {
            title: "Done",
            extendedProps: {
                deadline: "2026-10-01T15:30:00.000Z",
                priority: "medium",
                status: "overdue",
                completed: true,
            },
        },
    }).html;
    assert.match(completed, /class="fc-dot-event fc-status--overdue fc-event-completed"/);

    // No deadline renders an empty time node instead of "Invalid Date"
    const noDeadline = invoke(options.eventContent, {
        event: {
            title: "No deadline",
            extendedProps: { deadline: null, priority: "low" },
        },
    }).html;
    assert.match(noDeadline, /class="fc-event-time"><\/span/);
});

// The getter decides per event render: without it (desktop month view) the
// chip markup is unchanged — pins the branch against silently flipping the
// desktop rendering.
test("keeps the desktop month chips when the mobile getter is absent", () => {
    const options = createCalendarOptions({
        userTimeZone: "America/Los_Angeles",
        onEventDrop() {},
        onDateClick() {},
        onDatesSet() {},
        onEventClick() {},
        onEventContextMenu() {},
    });

    const content = invoke(options.eventContent, {
        event: {
            title: "Task",
            extendedProps: {
                deadline: "2026-10-01T15:30:00.000Z",
                priority: "high",
            },
        },
    });

    assert.match(content.html, /class="fc-custom-event"/);
    assert.match(content.html, /fc-priority-band/);
    assert.doesNotMatch(content.html, /fc-dot-event/);

    // A getter returning false keeps the chips as well (mouse user ≤ 639px)
    const mouseOptions = createCalendarOptions({
        userTimeZone: "America/Los_Angeles",
        onEventDrop() {},
        onDateClick() {},
        onDatesSet() {},
        onEventClick() {},
        onEventContextMenu() {},
        isMobileEventRendering: () => false,
    });
    const mouseContent = invoke(mouseOptions.eventContent, {
        event: {
            title: "Task",
            extendedProps: {
                deadline: "2026-10-01T15:30:00.000Z",
                priority: "high",
            },
        },
    });
    assert.match(mouseContent.html, /class="fc-custom-event"/);
});
