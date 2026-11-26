{{-- Color key for the calendar chips, rendered inside the filter popover:
     priority shows as the chip's left color band, deadline status tints the
     chip's time label (Overdue/Due Soon) AND rings the chip's neutral fill
     with a flat 1px deep-tone border (deep red / deep orange / deep blue /
     neutral gray, harmonized with the dark theme and kept distinct from the
     bright priority-band hues). The outlined swatches below use the exact
     ring tones. The priority swatches resolve from the shared
     `--color-priority-*` theme tokens (resources/css/app.css), matching the
     chip bands and daily-list dots. --}}
<div class="space-y-2.5 text-xs text-zinc-600 dark:text-zinc-300 sm:flex sm:flex-nowrap sm:items-center sm:gap-x-2 sm:gap-y-1 sm:space-y-0 md:whitespace-nowrap">
    {{-- Below md the groups may wrap inside the row so the selects keep
         their full labels at 640px; from md both stay on one line. --}}
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5 sm:gap-x-1.5 sm:gap-y-0.5 md:flex-nowrap md:gap-x-2 md:gap-y-1">
        <span class="font-medium text-zinc-900 dark:text-zinc-100 sm:max-xl:hidden">Priority:</span>
        <div class="flex items-center gap-1.5">
            <span class="h-3 w-1 rounded-full bg-priority-high"></span>
            <span class="text-zinc-900 dark:text-zinc-100">High</span>
        </div>
        <div class="flex items-center gap-1.5">
            <span class="h-3 w-1 rounded-full bg-priority-medium"></span>
            <span class="text-zinc-900 dark:text-zinc-100">Medium</span>
        </div>
        <div class="flex items-center gap-1.5">
            <span class="h-3 w-1 rounded-full bg-priority-low"></span>
            <span class="text-zinc-900 dark:text-zinc-100">Low</span>
        </div>
    </div>

    <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5 sm:gap-x-1.5 sm:gap-y-0.5 md:flex-nowrap md:gap-x-2 md:gap-y-1">
        <span class="font-medium text-zinc-900 dark:text-zinc-100 sm:max-xl:hidden">Status:</span>
        <div class="flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-[2px] border border-sky-700 bg-white dark:bg-zinc-800/90"></span>
            <span class="text-zinc-900 dark:text-zinc-100">In Progress</span>
        </div>
        <div class="flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-[2px] border border-red-700 bg-white dark:bg-zinc-800/90"></span>
            <span class="text-zinc-900 dark:text-zinc-100">Overdue</span>
        </div>
        <div class="flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-[2px] border border-amber-600 bg-white dark:bg-zinc-800/90"></span>
            <span class="text-zinc-900 dark:text-zinc-100">Due Soon</span>
        </div>
    </div>
</div>
