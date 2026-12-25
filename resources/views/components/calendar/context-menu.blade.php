<div
    x-ref="contextMenu"
    x-show="contextMenu.visible"
    x-cloak
    x-on:click.outside="closeContextMenu()"
    x-on:keydown.escape.stop.prevent="closeContextMenu()"
    x-on:keydown.escape.window="contextMenu.visible && closeContextMenu()"
    {{-- z-[10000] beats FullCalendar's .fc-popover { z-index: 9999 } (vendor
         CSS): the action menu must paint above the open "+N more" popover,
         whose rows would otherwise intercept taps on the menu items. --}}
    class="fixed z-[10000] w-44 rounded-lg border border-zinc-200 bg-white py-1 text-sm text-zinc-900 shadow-lg dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
    x-bind:style="`left: ${contextMenu.x}px; top: ${contextMenu.y}px;`"
>
    <button
        x-ref="contextMenuFirstAction"
        type="button"
        x-on:click="editTaskFromMenu()"
        class="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-zinc-100 dark:hover:bg-zinc-700"
    >
        <flux:icon name="pencil" class="size-4" />
        <span>Edit</span>
    </button>
    <button
        type="button"
        x-on:click="toggleTaskCompletion()"
        class="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-zinc-100 dark:hover:bg-zinc-700"
    >
        <flux:icon name="check-circle" class="size-4" />
        <span x-text="contextMenu.isCompleted ? 'Mark as Incomplete' : 'Mark as Complete'"></span>
    </button>
    <flux:modal.trigger name="confirm">
        <button
            type="button"
            x-on:click="
                closeContextMenu();
                $flux.modal('confirm').show();
            "
            class="flex w-full items-center gap-2 px-3 py-2 text-left text-red-600 hover:bg-zinc-100 dark:text-red-400 dark:hover:bg-zinc-700"
        >
            <flux:icon name="trash" class="size-4" />
            <span>Delete</span>
        </button>
    </flux:modal.trigger>
</div>
