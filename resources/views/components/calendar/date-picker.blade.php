<div
    wire:ignore
    data-calendar-date-picker
    {{-- Grid placement: ≤ 639px a compact slot in the full-width mobile row
         2 flex group beside Today, column 3 of the single row from 640px,
         and column 2 beside the navigation from lg up (desktop month view
         is placed in CSS). --}}
    class="col-start-1 row-start-3 flex w-fit min-w-0 shrink-0 items-center gap-1 rounded-lg border border-zinc-300 bg-zinc-100 px-1.5 py-2 focus-within:border-sky-500 focus-within:ring-1 focus-within:ring-sky-500 max-sm:w-fit sm:col-start-3 sm:row-start-1 sm:justify-self-start md:h-9 md:gap-1 md:py-1 lg:col-start-2 lg:row-start-1 calendar-wide:col-start-2 calendar-wide:row-start-1 dark:border-zinc-700/70 dark:bg-zinc-900/90"
>
    <flux:icon name="calendar-days" class="size-4 shrink-0 text-zinc-500 md:size-3.5 dark:text-zinc-400" />
    <input
        class="h-7 w-[6.5rem] min-w-0 border-0 bg-transparent p-0 text-xs leading-none text-zinc-900 outline-none focus:ring-0 md:w-32 md:flex-none md:text-sm dark:text-zinc-100"
        placeholder="Select Date.."
        type="text"
        x-ref="datePicker"
    />
</div>
