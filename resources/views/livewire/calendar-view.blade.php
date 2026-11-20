<div>
    <div
        class="mt-2 rounded-xl border border-zinc-200 bg-white/90 p-2 text-zinc-900 shadow-sm dark:border-zinc-700 dark:bg-zinc-800/90 dark:text-zinc-100 sm:p-4"
        x-data="taskCalendar($wire, {{ $calendarUserId }})"
    >

        {{-- Command bar: navigation, period picker, view toggle, filters --}}
        <x-calendar.toolbar />

        <!-- Calendar Container -->
        <div
            id="calendar-container"
            wire:ignore
            class="relative mt-3"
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
