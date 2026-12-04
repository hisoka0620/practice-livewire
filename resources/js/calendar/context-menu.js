// Right-click / touch action menu for calendar events. The Alpine component
// owns the visible state; these functions keep its interaction logic together.

export const MENU_WIDTH = 176;
export const MENU_HEIGHT = 128;

/**
 * Clamp the menu inside the viewport. Touch taps pass no trigger element, so
 * the tap point is clamped the same way as the ⋮ trigger's bottom-right edge.
 * @param {{clientX: number, clientY: number, triggerRight?: number, triggerBottom?: number, viewportWidth: number, viewportHeight: number}} input
 * @returns {{x: number, y: number}}
 */
export function clampContextMenuPosition({
    clientX,
    clientY,
    triggerRight,
    triggerBottom,
    viewportWidth,
    viewportHeight,
}) {
    return {
        x: Math.min(
            triggerRight ?? clientX,
            Math.max(0, viewportWidth - MENU_WIDTH),
        ),
        y: Math.min(
            triggerBottom ?? clientY,
            Math.max(0, viewportHeight - MENU_HEIGHT),
        ),
    };
}

/**
 * @param {any} host Alpine component instance
 * @param {any} wire Livewire component instance
 */
export function openContextMenu(host, wire, jsEvent, event, trigger = null) {
    const props = event.extendedProps || {};
    const triggerBounds = trigger?.getBoundingClientRect?.();
    const { x, y } = clampContextMenuPosition({
        clientX: jsEvent.clientX,
        clientY: jsEvent.clientY,
        triggerRight: triggerBounds?.right,
        triggerBottom: triggerBounds?.bottom,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
    });

    host.contextMenu = {
        visible: true,
        x,
        y,
        taskId: event.id,
        isCompleted: !!props.completed,
    };
    if (trigger) {
        requestAnimationFrame(() =>
            host.$refs.contextMenuFirstAction?.focus(),
        );
    }
}

/** @param {any} host */
export function closeContextMenu(host) {
    host.contextMenu.visible = false;
}

/**
 * @param {any} host Alpine component instance
 * @param {any} wire Livewire component instance
 */
export function editTaskFromMenu(host, wire) {
    const taskId = host.contextMenu.taskId;
    closeContextMenu(host);
    if (!taskId) return;
    wire.$dispatchTo("task-modal", "open-task-modal", {
        taskId: Number(taskId),
    });
}

/**
 * @param {any} host Alpine component instance
 * @param {any} wire Livewire component instance
 */
export function toggleTaskCompletion(host, wire) {
    const taskId = host.contextMenu.taskId;
    closeContextMenu(host);
    if (!taskId) return;
    host.runWireAction(wire.toggleTaskCompletion(taskId));
}

/**
 * @param {any} host Alpine component instance
 * @param {any} wire Livewire component instance
 */
export function deleteTaskFromMenu(host, wire) {
    const taskId = host.contextMenu.taskId;
    closeContextMenu(host);
    if (!taskId) return;
    host.runWireAction(wire.deleteTask(taskId));
}
