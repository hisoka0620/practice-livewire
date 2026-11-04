{{-- Single command bar for the calendar: period navigation, the date picker,
     the period title (mirroring calendar.view.title), the Month/Week toggle,
     and a popover holding the color legend and the filters. All navigation
     buttons delegate to the taskCalendar Alpine component, whose datesSet
     handler keeps the title, the picker, the toggle state, and the event
     fetch in sync. --}}
<div
    id="calendar-controls"
    class="flex w-full min-w-0 flex-wrap items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-800/90 px-2 py-2 text-zinc-100 shadow-sm md:grid md:grid-cols-2 md:gap-x-3 md:gap-y-2 calendar-wide:grid-cols-[minmax(0,1fr)_minmax(0,auto)_minmax(0,1fr)] calendar-wide:gap-y-0"
>
    <div class="flex min-w-0 shrink-0 items-center gap-2 md:col-start-1 md:row-start-2 calendar-wide:row-start-1">
        {{-- Period navigation --}}
        <div class="flex shrink-0 items-center gap-1">
            <button
                type="button"
                data-calendar-nav="prev"
                aria-label="Previous period"
                x-on:click="goPrev()"
                class="flex size-8 items-center justify-center rounded-md text-zinc-400 transition hover:bg-zinc-700/70 hover:text-zinc-100 focus-visible:outline-2 focus-visible:outline-sky-500 md:size-9"
            >
                <flux:icon name="chevron-left" class="size-4 md:size-5" />
            </button>
            <button
                type="button"
                data-calendar-nav="next"
                aria-label="Next period"
                x-on:click="goNext()"
                class="flex size-8 items-center justify-center rounded-md text-zinc-400 transition hover:bg-zinc-700/70 hover:text-zinc-100 focus-visible:outline-2 focus-visible:outline-sky-500 md:size-9"
            >
                <flux:icon name="chevron-right" class="size-4 md:size-5" />
            </button>
            <button
                type="button"
                data-calendar-nav="today"
                x-on:click="goToday()"
                class="flex h-8 items-center rounded-md px-2.5 text-xs font-medium text-zinc-300 transition hover:bg-zinc-700/70 hover:text-zinc-100 focus-visible:outline-2 focus-visible:outline-sky-500 md:h-9 md:text-sm"
            >
                Today
            </button>
        </div>

        {{-- Date picker --}}
        <x-calendar.date-picker />
    </div>

    {{-- Period title — mirrors calendar.view.title ("October 2026" in month
         view, the week's date range in week view). It is the visual focus of
         the command bar and stays centered without truncating. --}}
    <h2
        data-calendar-period
        x-text="periodTitle"
        class="min-w-[8rem] flex-1 basis-auto text-center text-base font-semibold leading-tight text-zinc-100 md:col-span-2 md:row-start-1 md:w-fit md:max-w-full md:min-w-0 md:justify-self-center md:text-xl calendar-wide:col-start-2 calendar-wide:col-span-1"
    ></h2>

    <div class="ml-auto flex shrink-0 items-center gap-2 md:col-start-2 md:row-start-2 md:ml-0 md:justify-self-end calendar-wide:col-start-3 calendar-wide:row-start-1">
        {{-- Month / Week toggle (Week is disabled on mobile by syncResponsiveView) --}}
        <div
            role="group"
            aria-label="Calendar view"
            class="flex items-center rounded-md border border-zinc-700/70 bg-zinc-900/90 p-0.5"
        >
            <button
                type="button"
                data-calendar-view="dayGridMonth"
                x-on:click="changeView('dayGridMonth')"
                :aria-pressed="activeView === 'dayGridMonth' ? 'true' : 'false'"
                :class="activeView === 'dayGridMonth'
                    ? 'bg-zinc-700 text-zinc-100 shadow-sm'
                    : 'text-zinc-400 hover:text-zinc-200'"
                class="rounded-[0.3rem] px-2.5 py-1 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-sky-500 md:px-3 md:py-1.5 md:text-sm"
            >
                Month
            </button>
            <button
                type="button"
                data-calendar-view="timeGridWeek"
                x-on:click="changeView('timeGridWeek')"
                x-show="!isMobile"
                :disabled="isMobile"
                :tabindex="isMobile ? -1 : 0"
                :aria-hidden="isMobile ? 'true' : 'false'"
                :aria-pressed="activeView === 'timeGridWeek' ? 'true' : 'false'"
                :class="activeView === 'timeGridWeek'
                    ? 'bg-zinc-700 text-zinc-100 shadow-sm'
                    : 'text-zinc-400 hover:text-zinc-200'"
                class="rounded-[0.3rem] px-2.5 py-1 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-sky-500 md:px-3 md:py-1.5 md:text-sm"
            >
                Week
            </button>
        </div>

        {{-- Filters + legend popover --}}
        <div
            x-data="{
                open: false,
                get hasFilter() {
                    return Boolean(
                        $wire.filters.priority ||
                        $wire.filters.taskStatus
                    )
                }
            }"
            class="relative"
            x-on:click.outside="open = false"
        >
            <button
                type="button"
                data-calendar-filter-toggle
                aria-label="Filters"
                :aria-expanded="open ? 'true' : 'false'"
                x-on:click="open = !open"
                class="flex h-8 items-center gap-1.5 rounded-md border border-zinc-700/70 bg-zinc-900/90 px-2.5 text-xs font-medium text-zinc-300 transition hover:border-zinc-600 hover:text-zinc-100 focus-visible:outline-2 focus-visible:outline-sky-500 md:h-9 md:text-sm"
            >
                <flux:icon name="funnel" class="size-3.5 md:size-4" />
                Filter
            </button>

            <div
                x-show="open"
                x-cloak
                x-transition.opacity.duration.150ms
                class="absolute right-0 top-full z-30 mt-2 w-72 rounded-lg border border-zinc-700 bg-zinc-800 p-3 shadow-xl"
            >
                <x-calendar.legend />

                <div class="mt-3 border-t border-zinc-700 pt-3">
                    <x-calendar.filters />
                </div>
            </div>
        </div>
    </div>
</div>
