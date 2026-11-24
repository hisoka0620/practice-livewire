<div>
    <div
        id="calendar-view-shell"
        class="flex flex-col rounded-xl border border-zinc-200 bg-white/90 p-2 text-zinc-900 shadow-sm dark:border-zinc-700 dark:bg-zinc-800/90 dark:text-zinc-100 sm:h-[calc(100dvh-80px)] sm:min-h-0 sm:p-4 lg:h-[calc(100dvh-88px)]"
        x-data="taskCalendar($wire)"
    >

        {{-- Command bar: navigation, period picker, view toggle, filters --}}
        <x-calendar.toolbar />

        {{-- Desktop and tablet filters remain visible below the command bar. --}}
        <div
            x-data="{
                get hasFilter() {
                    return Boolean($wire.filters.priority || $wire.filters.taskStatus)
                }
            }"
            data-calendar-filter-bar
            class="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-zinc-200 bg-white/90 px-3 py-2 text-zinc-900 shadow-sm dark:border-zinc-700 dark:bg-zinc-800/90 dark:text-zinc-100 max-sm:hidden sm:mt-2 sm:py-[5px]"
        >
            <div class="flex min-w-[22rem] flex-1">
                <x-calendar.filters />
            </div>
            <div class="min-w-[20rem] flex-[1_1_20rem] border-t border-zinc-200 pt-2 dark:border-zinc-700 sm:border-l sm:border-t-0 sm:pt-0 sm:ps-3">
                <x-calendar.legend />
            </div>
        </div>

        <!-- Calendar Container -->
        <div
            id="calendar-container"
            wire:ignore
            class="relative mt-3 min-h-0 flex-1 sm:mt-1.5"
        >

            <x-calendar.loading-spinner />

            <div
                id="task-calendar"
                class="rounded-xl bg-white text-zinc-900 dark:bg-zinc-900/90 dark:text-zinc-100"
            ></div>
        </div>

        {{-- Mobile daily task list for the selected day (≤ 639px) --}}
        <x-calendar.daily-list />

        {{-- Right-click context menu --}}
        <x-calendar.context-menu />

        {{-- Modal for confirming the deletion of a calendar event --}}
        <x-calendar.delete-modal />

        {{-- Modal for error notifications --}}
        <x-calendar.error-modal />
    </div>
</div>
