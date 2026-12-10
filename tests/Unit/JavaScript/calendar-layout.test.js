import assert from "node:assert/strict";
import test from "node:test";
import {
    attachCalendarOverlay,
    createCalendarLayoutObserver,
    createCommandSurfaceUpdateObserver,
} from "../../../resources/js/calendar/layout.js";

test("observes calendar layout and updates header height", () => {
    const originalResizeObserver = globalThis.ResizeObserver;
    const originalGetComputedStyle = globalThis.getComputedStyle;
    const toolbar = { offsetHeight: 36 };
    const observed = [];
    let onResize;
    let disconnected = false;
    let headerHeight;

    globalThis.ResizeObserver = class {
        constructor(callback) {
            onResize = callback;
        }

        observe(element) {
            observed.push(element);
        }

        unobserve() {}

        disconnect() {
            disconnected = true;
        }
    };
    Object.defineProperty(globalThis, "getComputedStyle", {
        configurable: true,
        value: () => ({ marginBottom: "4px" }),
    });

    try {
        const calendarEl = {
            querySelector: () => toolbar,
            style: {
                setProperty(name, value) {
                    assert.equal(name, "--fc-header-height");
                    headerHeight = value;
                },
            },
        };
        const observer = createCalendarLayoutObserver(calendarEl);

        assert.deepEqual(observed, [toolbar, calendarEl]);
        assert.equal(headerHeight, "40px");

        toolbar.offsetHeight = 42;
        if (!onResize) {
            throw new Error("ResizeObserver callback was not registered.");
        }
        Reflect.apply(onResize, null, []);
        assert.equal(headerHeight, "46px");

        observer.disconnect();
        assert.equal(disconnected, true);
    } finally {
        if (originalResizeObserver) {
            globalThis.ResizeObserver = originalResizeObserver;
        } else {
            delete globalThis.ResizeObserver;
        }
        if (originalGetComputedStyle) {
            globalThis.getComputedStyle = originalGetComputedStyle;
        } else {
            delete globalThis.getComputedStyle;
        }
    }
});

test("attaches the overlay to the current view harness only once", () => {    let appendCount = 0;
    const harness = {
        appendChild(overlay) {
            appendCount++;
            overlay.parentElement = harness;
        },
    };
    const overlay = { parentElement: null };
    const calendarEl = {
        querySelector: () => harness,
    };

    attachCalendarOverlay(calendarEl, overlay);
    attachCalendarOverlay(calendarEl, overlay);

    assert.equal(overlay.parentElement, harness);
    assert.equal(appendCount, 1);
});

test("asks FullCalendar to resize from command-surface changes only", () => {
    const originalResizeObserver = globalThis.ResizeObserver;
    const originalRaf = globalThis.requestAnimationFrame;
    const originalCancelRaf = globalThis.cancelAnimationFrame;
    const observed = [];
    const frames = new Map();
    let onResize;
    let disconnected = false;
    let frameId = 0;
    let updateSizeCalls = 0;

    globalThis.ResizeObserver = class {
        constructor(callback) {
            onResize = callback;
        }

        observe(element) {
            observed.push(element);
        }

        unobserve() {}

        disconnect() {
            disconnected = true;
        }
    };
    globalThis.requestAnimationFrame = (callback) => {
        frameId += 1;
        frames.set(frameId, callback);
        return frameId;
    };
    globalThis.cancelAnimationFrame = (id) => {
        frames.delete(id);
    };

    try {
        const commandSurface = { id: "calendar-command-surface" };
        const observer = createCommandSurfaceUpdateObserver(
            /** @type {any} */ (commandSurface),
            () => {
                updateSizeCalls += 1;
            },
        );

        assert.ok(observer);
        // Only the command surface is observed: watching the calendar
        // container would loop because updateSize() resizes it.
        assert.deepEqual(observed, [commandSurface]);

        // A burst of notifications coalesces into one animation frame.
        Reflect.apply(onResize, null, [{ target: commandSurface }]);
        Reflect.apply(onResize, null, [{ target: commandSurface }]);
        assert.equal(frames.size, 1);
        assert.equal(updateSizeCalls, 0);

        const [callback] = frames.values();
        callback();
        assert.equal(updateSizeCalls, 1);

        // The next change schedules a fresh frame, not an immediate call.
        Reflect.apply(onResize, null, [{ target: commandSurface }]);
        assert.equal(frames.size, 2);
        assert.equal(updateSizeCalls, 1);

        observer.disconnect();
        assert.equal(disconnected, true);
    } finally {
        if (originalResizeObserver) {
            globalThis.ResizeObserver = originalResizeObserver;
        } else {
            delete globalThis.ResizeObserver;
        }
        if (originalRaf) {
            globalThis.requestAnimationFrame = originalRaf;
        } else {
            delete globalThis.requestAnimationFrame;
        }
        if (originalCancelRaf) {
            globalThis.cancelAnimationFrame = originalCancelRaf;
        } else {
            delete globalThis.cancelAnimationFrame;
        }
    }
});

test("skips the command-surface observer without an element or ResizeObserver", () => {
    const originalResizeObserver = globalThis.ResizeObserver;

    try {
        globalThis.ResizeObserver = class {
            constructor() {
                throw new Error("observer must not be created");
            }

            observe() {}

            unobserve() {}

            disconnect() {}
        };

        assert.equal(createCommandSurfaceUpdateObserver(null, () => {}), null);
        assert.equal(createCommandSurfaceUpdateObserver(undefined, () => {}), null);
    } finally {
        if (originalResizeObserver) {
            globalThis.ResizeObserver = originalResizeObserver;
        } else {
            delete globalThis.ResizeObserver;
        }
    }
});
