{{-- Single command bar for the calendar: period navigation, the date picker,
     the period title (mirroring calendar.view.title), the Month/Week toggle,
     and a popover holding the color legend and the filters. All navigation
     buttons delegate to the taskCalendar Alpine component, whose datesSet
     handler keeps the title, the picker, the toggle state, and the event
     fetch in sync.

     The bar is one grid whose column template is shared by every breakpoint:

     [nav auto] [picker auto] [title 1fr] [toggle auto] [filter auto]

     Each breakpoint only re-places the five items:
           - ≤ 639px (mobile): two rows — row 1 prev / title / next, row 2
        today / date picker / filter. The nav wrapper dissolves with
        display:contents so its buttons join the grid directly (prev/next
        flank the title, Today drops to row 2), the Month/Week toggle is
        hidden (mobile is always the month view), and the filter button
        collapses to its icon.
      - 640px–767px: three rows (row 1 title, row 2 nav + view toggle,
       row 3 date picker + filter) so 320px fits without unpredictable
       flex-wrap behaviour. The filter button collapses to its icon.
     - 768px (md): two rows (row 1 title, row 2 nav/picker left and
       toggle/filter right) preserving the previous tablet layout.
     - 1440px (calendar-wide): a single row; the title spans the full grid
       and stays exactly centered regardless of side group widths.
     The filter popover becomes a bottom sheet below md and keeps the
     anchored dropdown from md up. --}}
<div
    id="calendar-controls"
    class="grid w-full min-w-0 grid-cols-[minmax(0,auto)_minmax(0,auto)_minmax(0,1fr)_minmax(0,auto)_minmax(0,auto)] max-sm:grid-cols-[minmax(0,auto)_minmax(0,1fr)_minmax(0,auto)] items-center gap-x-2 gap-y-2 rounded-lg border border-zinc-700 bg-zinc-800/90 px-2 py-2 text-zinc-100 shadow-sm md:gap-x-3 md:gap-y-2"
>
    {{-- Period navigation. ≤ 639px the wrapper dissolves (display:contents)
         so prev/next flank the title on row 1 and Today moves to row 2; from
         640px up it is the flex nav group of the classic bar. --}}
    <div
        class="col-start-1 row-start-2 flex shrink-0 items-center gap-1 calendar-wide:row-start-1 max-sm:contents"
    >
        <button
            type="button"
            data-calendar-nav="prev"
            aria-label="Previous period"
            x-on:click="goPrev()"
            class="flex size-8 items-center justify-center rounded-md text-zinc-400 transition hover:bg-zinc-700/70 hover:text-zinc-100 focus-visible:outline-2 focus-visible:outline-sky-500 max-sm:col-start-1 max-sm:row-start-1 max-sm:justify-self-start md:size-9"
        >
            <flux:icon name="chevron-left" class="size-4 md:size-5" />
        </button>
        <button
            type="button"
            data-calendar-nav="next"
            aria-label="Next period"
            x-on:click="goNext()"
            class="flex size-8 items-center justify-center rounded-md text-zinc-400 transition hover:bg-zinc-700/70 hover:text-zinc-100 focus-visible:outline-2 focus-visible:outline-sky-500 max-sm:col-start-3 max-sm:row-start-1 max-sm:justify-self-end md:size-9"
        >
            <flux:icon name="chevron-right" class="size-4 md:size-5" />
        </button>
        <button
            type="button"
            data-calendar-nav="today"
            x-on:click="goToday()"
            class="flex h-8 items-center rounded-md px-2.5 text-xs font-medium text-zinc-300 transition hover:bg-zinc-700/70 hover:text-zinc-100 focus-visible:outline-2 focus-visible:outline-sky-500 max-sm:col-start-1 max-sm:row-start-2 max-sm:justify-self-start md:h-9 md:text-sm"
        >
            Today
        </button>
    </div>

    {{-- Date picker (flatpickr input; grid placement lives in the
         date-picker component so its wire:ignore wrapper stays intact) --}}
    <x-calendar.date-picker />

    {{-- Period title — mirrors calendar.view.title ("October 2026" in month
         view, the week's date range in week view). It spans the full grid so
         its centered box is exactly centered at every breakpoint; on mobile
         it sits in the middle column between prev/next instead. --}}
    <h2
        data-calendar-period
        x-text="periodTitle"
        class="col-span-full row-start-1 max-sm:col-span-1 max-sm:col-start-2 min-w-0 max-w-full justify-self-center text-center text-base font-semibold leading-tight text-zinc-100 md:text-xl"
    ></h2>

    {{-- Month / Week toggle (Week is disabled on mobile by syncResponsiveView;
         the whole toggle is hidden ≤ 639px where the month view is forced) --}}
    <div
        role="group"
        aria-label="Calendar view"
        class="col-start-5 row-start-2 flex items-center justify-self-end rounded-md border border-zinc-700/70 bg-zinc-900/90 p-0.5 md:col-start-4 calendar-wide:col-start-4 calendar-wide:row-start-1 max-sm:hidden"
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

    {{-- Filters + legend popover (bottom sheet below md, dropdown from md up) --}}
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
        class="relative col-start-5 row-start-3 justify-self-end max-sm:col-start-3 max-sm:row-start-2 md:col-start-5 md:row-start-2 calendar-wide:col-start-5 calendar-wide:row-start-1"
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
            <span class="max-md:hidden">Filter</span>
        </button>

        <div
            x-show="open"
            x-cloak
            x-transition.opacity.duration.150ms
            class="fixed inset-x-2 bottom-2 z-30 max-h-[70vh] overflow-y-auto rounded-lg border border-zinc-700 bg-zinc-800 p-3 shadow-xl md:absolute md:top-full md:right-0 md:bottom-auto md:left-auto md:mt-2 md:max-h-none md:w-72 md:overflow-visible"
        >
            <x-calendar.legend />

            <div class="mt-3 border-t border-zinc-700 pt-3">
                <x-calendar.filters />
            </div>
        </div>
    </div>
</div>
