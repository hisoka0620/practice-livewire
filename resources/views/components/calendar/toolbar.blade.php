{{-- Single command bar for the calendar: period navigation, the date picker,
     the period title (mirroring calendar.view.title), the Month/Week toggle,
     and a popover holding the color legend and the filters. All navigation
     buttons delegate to the taskCalendar Alpine component, whose datesSet
     handler keeps the title, the picker, the toggle state, and the event
     fetch in sync.

     The bar uses one base grid whose column template is shared by every
     breakpoint:

     [nav auto] [picker auto] [title 1fr] [toggle auto] [filter auto]

     At ≥1024px in month view, calendar.css switches to
     [nav auto] [title 1fr] [picker auto] [toggle auto].

     Each breakpoint only re-places the five items:
           - ≤ 639px (mobile): two rows — row 1 [prev][title][next] anchored left
        with fixed gaps; the Month badge goes to the right edge. Row 2
        holds Today, the compact date picker, and Filter. The nav wrapper
        dissolves with display:contents so its buttons join the grid
        directly; the Month/Week toggle is hidden (mobile is always the
        month view) and the filter button collapses to its icon.
      - 640px–1023px: one row — [nav][title][date picker][view toggle].
       The picker sits next to the title in the flexible column and the
       toggle aligns to the right edge; smaller controls keep the row
       within 640px.
     - 1024px+: one row. The month view uses a reference-style layout with
       navigation and title on the left, and the date picker and view toggle
       on the right; the week view keeps its existing centered title.
     The mobile filter popover stays a bottom sheet below 640px. --}}
<div
    id="calendar-controls"
    class="relative grid w-full min-w-0 grid-cols-[minmax(0,auto)_minmax(0,auto)_minmax(0,1fr)_minmax(0,auto)_minmax(0,auto)] max-sm:grid-cols-[auto_auto_auto_1fr_auto] items-center gap-x-2 gap-y-2 rounded-lg border border-zinc-200 bg-white/90 px-2 py-2 text-zinc-900 shadow-sm dark:border-zinc-700 dark:bg-zinc-800/90 dark:text-zinc-100 sm:rounded-none sm:border-0 sm:bg-transparent sm:px-3 sm:py-2 sm:shadow-none sm:dark:bg-transparent md:gap-x-3 md:gap-y-2"
>
    {{-- Period navigation. ≤ 639px the wrapper dissolves (display:contents)
         so prev/next flank the title on row 1; Today lives in the mobile
         row 2 group instead. From 640px up it is the classic nav group. --}}
    <div
        class="col-start-1 row-start-2 flex shrink-0 items-center gap-1 sm:row-start-1 lg:row-start-1 calendar-wide:row-start-1 max-sm:contents"
    >
        <button
            type="button"
            data-calendar-nav="prev"
            aria-label="Previous period"
            x-on:click="goPrev()"
            class="flex size-8 items-center justify-center rounded-md text-zinc-500 transition hover:bg-zinc-200/70 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-sky-500 max-sm:col-start-1 max-sm:row-start-1 max-sm:justify-self-start dark:text-zinc-400 dark:hover:bg-zinc-700/70 dark:hover:text-zinc-100 md:size-9"
        >
            <flux:icon name="chevron-left" class="size-4 md:size-5" />
        </button>
        <button
            type="button"
            data-calendar-nav="next"
            aria-label="Next period"
            x-on:click="goNext()"
            class="flex size-8 items-center justify-center rounded-md text-zinc-500 transition hover:bg-zinc-200/70 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-sky-500 max-sm:col-start-3 max-sm:row-start-1 dark:text-zinc-400 dark:hover:bg-zinc-700/70 dark:hover:text-zinc-100 md:size-9"
        >
            <flux:icon name="chevron-right" class="size-4 md:size-5" />
        </button>
        <button
            type="button"
            data-calendar-nav="today"
            x-on:click="goToday()"
            class="flex h-8 items-center rounded-md px-2.5 text-xs font-medium text-zinc-600 transition hover:bg-zinc-200/70 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-sky-500 max-sm:hidden dark:text-zinc-300 dark:hover:bg-zinc-700/70 dark:hover:text-zinc-100 md:h-9 md:text-sm"
        >
            Today
        </button>
    </div>

    {{-- Mobile row 2: Today / compact picker / Filter share one full-width
         flex row so the picker is not squeezed by row 1's columns. From
         640px the wrapper dissolves and each control keeps its grid slot. --}}
    <div
        class="col-span-full row-start-2 flex min-w-0 items-center gap-2 sm:contents"
    >
        <button
            type="button"
            data-calendar-nav-mobile="today"
            x-on:click="goToday()"
            class="hidden h-8 items-center rounded-md px-2.5 text-xs font-medium text-sky-600 transition hover:bg-zinc-200/70 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-sky-500 max-sm:flex dark:text-sky-300 dark:hover:bg-zinc-700/70 dark:hover:text-zinc-100"
        >
            Today
        </button>

        {{-- Date picker (flatpickr input; grid placement lives in the
             date-picker component so its wire:ignore wrapper stays intact) --}}
        <x-calendar.date-picker />

        {{-- Mobile-only filters + legend popover. --}}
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
            class="relative col-start-5 row-start-3 justify-self-end max-sm:ml-auto md:col-start-5 md:row-start-2 calendar-wide:col-start-5 calendar-wide:row-start-1 sm:hidden"
            x-on:click.outside="open = false"
        >
            <button
                type="button"
                data-calendar-filter-toggle
                aria-label="Filters"
                :aria-expanded="open ? 'true' : 'false'"
                x-on:click="open = !open"
                class="relative flex h-8 items-center gap-1.5 rounded-md border border-zinc-300 bg-zinc-100 px-2.5 text-xs font-medium text-zinc-600 transition hover:border-zinc-400 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-sky-500 dark:border-zinc-700/70 dark:bg-zinc-900/90 dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-zinc-100 md:h-9 md:text-sm"
            >
                <flux:icon name="funnel" class="size-3.5 md:size-4" />
                <span data-calendar-filter-label class="hidden max-sm:inline lg:inline">Filter</span>
                <span
                    x-cloak
                    x-show="hasFilter"
                    class="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-priority-high"
                    aria-hidden="true"
                ></span>
            </button>

            <div
                x-show="open"
                x-cloak
                x-transition.opacity.duration.150ms
                class="fixed inset-x-2 bottom-2 z-30 max-h-[70vh] overflow-y-auto rounded-lg border border-zinc-200 bg-white p-3 shadow-xl dark:border-zinc-700 dark:bg-zinc-800 md:absolute md:top-full md:right-0 md:bottom-auto md:left-auto md:mt-2 md:max-h-none md:w-72 md:overflow-visible"
            >
                <x-calendar.legend />

                <div class="mt-3 border-t border-zinc-200 pt-3 dark:border-zinc-700">
                    <x-calendar.filters />
                </div>
            </div>
        </div>
    </div>

    {{-- Period title — mirrors calendar.view.title ("October 2026" in month
         view, the week's date range in week view). The default grid centers
         it; desktop month view places it after navigation, and mobile keeps
         it between prev/next. --}}
    <h2
        data-calendar-period
        x-text="periodTitle"
        class="col-span-full row-start-1 max-sm:col-span-1 max-sm:col-start-2 min-w-0 max-w-full justify-self-center text-center text-base font-semibold leading-tight text-zinc-900 max-sm:w-max max-sm:max-w-none max-sm:justify-self-start max-sm:whitespace-nowrap max-[360px]:text-sm dark:text-zinc-100 sm:col-span-1 sm:col-start-2 sm:justify-self-start sm:text-left md:text-xl lg:col-start-3 lg:justify-self-center lg:text-center"
    ></h2>

    {{-- Static view label on mobile: the Month/Week toggle is hidden there,
         so the target layout keeps a lightweight "Month" badge on row 1. --}}
    <span
        data-calendar-mobile-view-label
        class="hidden max-sm:col-start-5 max-sm:row-start-1 max-sm:block max-sm:justify-self-end rounded-lg bg-zinc-100 px-2 py-0.5 text-xs font-medium text-sky-600 dark:bg-zinc-900/90 dark:text-sky-300"
    >Month</span>

    {{-- Month / Week toggle (Week is disabled on mobile by syncResponsiveView;
         the whole toggle is hidden ≤ 639px where the month view is forced) --}}
    <div
        role="group"
        aria-label="Calendar view"
        class="col-start-5 row-start-2 flex items-center justify-self-end rounded-md border border-zinc-300 bg-zinc-100 p-0.5 dark:border-zinc-700/70 dark:bg-zinc-900/90 sm:col-start-4 sm:row-start-1 lg:row-start-1 calendar-wide:col-start-4 calendar-wide:row-start-1 max-sm:hidden"
    >
        <button
            type="button"
            data-calendar-view="dayGridMonth"
            x-on:click="changeView('dayGridMonth')"
            :aria-pressed="activeView === 'dayGridMonth' ? 'true' : 'false'"
            :class="activeView === 'dayGridMonth'
                ? 'bg-zinc-200 text-zinc-900 shadow-sm dark:bg-zinc-700 dark:text-zinc-100'
                : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'"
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
                ? 'bg-zinc-200 text-zinc-900 shadow-sm dark:bg-zinc-700 dark:text-zinc-100'
                : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'"
            class="rounded-[0.3rem] px-2.5 py-1 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-sky-500 md:px-3 md:py-1.5 md:text-sm"
        >
            Week
        </button>
    </div>
</div>
