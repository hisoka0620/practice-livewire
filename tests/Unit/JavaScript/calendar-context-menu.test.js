import assert from "node:assert/strict";
import test from "node:test";
import {
    clampContextMenuPosition,
    closeContextMenu,
    editTaskFromMenu,
} from "../../../resources/js/calendar/context-menu.js";

test("opens a tap menu at the clamped touch point", () => {
    assert.deepEqual(
        clampContextMenuPosition({
            clientX: 900,
            clientY: 700,
            viewportWidth: 800,
            viewportHeight: 600,
        }),
        { x: 624, y: 472 },
    );
});

test("opens a trigger menu at its bottom-right edge", () => {
    assert.deepEqual(
        clampContextMenuPosition({
            clientX: 10,
            clientY: 20,
            triggerRight: 250,
            triggerBottom: 300,
            viewportWidth: 800,
            viewportHeight: 600,
        }),
        { x: 250, y: 300 },
    );
});

test("never places the menu outside a tiny viewport", () => {
    assert.deepEqual(
        clampContextMenuPosition({
            clientX: 30,
            clientY: 40,
            viewportWidth: 100,
            viewportHeight: 100,
        }),
        { x: 0, y: 0 },
    );
});

test("closing the menu keeps the task id for the action handlers", () => {
    const host = { contextMenu: { visible: true, taskId: "42" } };
    closeContextMenu(host);
    assert.equal(host.contextMenu.visible, false);
    assert.equal(host.contextMenu.taskId, "42");
});

test("the Edit action closes the menu before dispatching", () => {
    const dispatched = [];
    const host = { contextMenu: { visible: true, taskId: "42" } };
    const wire = {
        $dispatchTo: (...args) => dispatched.push(args),
    };
    editTaskFromMenu(host, wire);

    assert.equal(host.contextMenu.visible, false);
    assert.deepEqual(dispatched, [
        ["task-modal", "open-task-modal", { taskId: 42 }],
    ]);
});
