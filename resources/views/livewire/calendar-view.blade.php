<div>
    <div
        id="calendar-view-shell"
        class="flex flex-col text-zinc-900 dark:text-zinc-100 max-sm:rounded-xl max-sm:border max-sm:border-zinc-200 max-sm:bg-white/90 max-sm:p-2 max-sm:shadow-sm max-sm:dark:border-zinc-700 max-sm:dark:bg-zinc-800/90 sm:h-[calc(100dvh-56px)] sm:min-h-0"
        x-data="taskCalendar($wire)"
        :class="{
            'calendar-month-desktop': activeView === 'dayGridMonth',
            'calendar-week-desktop': activeView === 'timeGridWeek'
        }"
    >

        {{-- The toolbar and filter bar share a bordered surface except in
             desktop month view, where they get separate frames. Below 640px
             the wrapper is display:contents so the toolbar keeps its mobile
             card and the filter bar stays hidden behind the Filters popover. --}}
        <div
            id="calendar-command-surface"
            class="max-sm:contents sm:rounded-lg sm:border sm:border-zinc-200 sm:bg-white/90 sm:shadow-sm sm:dark:border-zinc-700 sm:dark:bg-zinc-800/90"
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
                class="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-1.5 text-zinc-900 dark:text-zinc-100 max-sm:hidden sm:flex-nowrap sm:border-t sm:border-zinc-200 sm:dark:border-zinc-700 sm:px-2 md:px-2.5"
            >
                <div class="flex min-w-0 flex-[1_1_26rem] flex-wrap items-center gap-2 sm:flex-[1_1_auto] sm:flex-nowrap sm:gap-1.5">
                    <x-calendar.filters />
                </div>
                {{-- The filters and the legend share one row from 640px;
                     below that the filter bar is hidden behind the popover. --}}
                <div class="w-full border-t border-zinc-200 pt-1.5 dark:border-zinc-700 sm:min-w-0 sm:w-auto sm:max-w-[17.5rem] sm:flex-none sm:border-t-0 sm:border-l sm:pt-0 sm:ps-2 md:max-w-none md:ps-2.5">
                    <x-calendar.legend />
                </div>
            </div>
        </div>

        <!-- Calendar Container -->
        <div
            id="calendar-container"
            wire:ignore
            class="relative mt-3 min-h-0 flex-1 max-sm:rounded-xl max-sm:bg-white max-sm:pb-2 max-sm:dark:bg-zinc-900/90 sm:mt-2 sm:rounded-lg sm:border sm:border-zinc-200 sm:dark:border-zinc-700"
        >

            <x-calendar.loading-spinner />

            <div
                id="task-calendar"
                class="rounded-xl bg-white text-zinc-900 max-sm:rounded-none max-sm:bg-transparent sm:rounded-lg dark:bg-zinc-900/90 dark:text-zinc-100 max-sm:dark:bg-transparent"
            ></div>

            <x-calendar.mobile-legend />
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
