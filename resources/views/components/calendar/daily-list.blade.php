{{-- Mobile-only daily task list under the month grid (≤ 639px): the selected
     day's tasks (time ascending, identical times by the higher priority
     first), an empty state with a create shortcut prefilled with the selected
     day, or a hint when no day is selected. All state and actions live on the
     taskCalendar Alpine component (resources/js/calendar.js); the rows are
     built by calendar/daily-list.js from the already-fetched events. --}}
<div
    x-cloak
    x-show="isMobile"
    data-calendar-day-list
    class="mt-3 rounded-lg border border-zinc-200 bg-white/90 p-3 text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800/90 dark:text-zinc-100"
>
    <template x-if="selectedDay">
        <div>
            <p
                class="mb-1 text-xs font-medium text-zinc-500 dark:text-zinc-400"
                data-calendar-day-heading
                x-text="dayHeading"
            ></p>

            <ul
                x-show="dayTasks.length"
                class="flex flex-col"
                data-calendar-day-tasks
            >
                <template x-for="task in dayTasks" :key="task.id">
                    <li>
                        <button
                            type="button"
                            x-on:click="openTaskFromDayList(task.id)"
                            class="flex w-full items-center gap-2 rounded-md px-1.5 py-1.5 text-left transition hover:bg-zinc-100/70 focus-visible:outline-2 focus-visible:outline-sky-500 dark:hover:bg-zinc-700/60"
                        >
                            <span
                                class="size-2 shrink-0 rounded-full"
                                :style="`background:${task.color};`"
                                aria-hidden="true"
                            ></span>
                            <span
                                class="w-14 shrink-0 text-xs tabular-nums text-zinc-500 dark:text-zinc-400"
                                x-text="task.timeLabel"
                            ></span>
                            <span
                                class="min-w-0 flex-1 truncate text-sm font-medium"
                                :class="task.completed
                                    ? 'text-zinc-500 line-through'
                                    : 'text-zinc-900 dark:text-zinc-100'"
                                x-text="task.title"
                            ></span>
                        </button>
                    </li>
                </template>
            </ul>

            <div
                x-show="!dayTasks.length"
                class="flex flex-col items-center gap-2 py-1 text-center"
                data-calendar-day-empty
            >
                <p class="text-sm text-zinc-500 dark:text-zinc-400" data-calendar-day-empty-label>
                    No tasks for this day.
                </p>
                <button
                    type="button"
                    data-calendar-day-add
                    x-on:click="openCreateForSelectedDay()"
                    class="flex h-8 items-center gap-1.5 rounded-md border border-sky-500/60 bg-sky-500/10 px-3 text-xs font-medium text-sky-700 transition hover:bg-sky-500/20 focus-visible:outline-2 focus-visible:outline-sky-500 dark:text-sky-300"
                >
                    <flux:icon name="plus-circle" class="size-3.5" />
                    {{ __('app.add_task') }}
                </button>
            </div>
        </div>
    </template>

    <template x-if="!selectedDay">
        <p class="py-1 text-center text-sm text-zinc-500 dark:text-zinc-400" data-calendar-day-hint>
            Tap a date to see that day's tasks.
        </p>
    </template>
</div>
