<div
    wire:ignore
    data-calendar-date-picker
    {{-- Grid placement: ≤ 639px the middle slot of row 2 (today / picker /
         filter), row 3 left on the 640–767px bar, row 2 next to the nav group
         from md up, single row with the nav group from lg. --}}
    class="col-start-1 row-start-3 max-sm:col-start-2 max-sm:row-start-2 max-sm:justify-self-start md:col-start-2 md:row-start-2 lg:col-start-2 lg:row-start-1 calendar-wide:col-start-2 calendar-wide:row-start-1 flex min-w-0 w-fit shrink-0 items-center gap-1 rounded-lg border border-zinc-300 bg-zinc-100 px-1.5 py-2 focus-within:border-sky-500 focus-within:ring-1 focus-within:ring-sky-500 dark:border-zinc-700/70 dark:bg-zinc-900/90 md:h-9 md:gap-1 md:py-1"
>
    <flux:icon
        name="calendar-days"
        class="size-4 shrink-0 text-zinc-500 dark:text-zinc-400 md:size-3.5"
    />
    <input
        class="h-7 w-[6.5rem] min-w-0 border-0 bg-transparent p-0 text-xs leading-none text-zinc-900 outline-none focus:ring-0 dark:text-zinc-100 md:w-32 md:flex-none md:text-sm"
        placeholder="Select Date.."
        type="text"
        x-ref="datePicker"
    />
</div>
