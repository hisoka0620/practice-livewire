<div
    wire:ignore
    data-calendar-date-picker
    class="flex min-w-0 w-fit shrink-0 items-center gap-1 rounded-lg border border-zinc-700/70 bg-zinc-900/90 px-1.5 py-2 focus-within:border-sky-500 focus-within:ring-1 focus-within:ring-sky-500 md:h-9 md:gap-1 md:py-1"
>
    <flux:icon
        name="calendar-days"
        class="size-4 shrink-0 text-zinc-400 md:size-3.5"
    />
    <input
        class="h-7 w-[6.5rem] min-w-0 border-0 bg-transparent p-0 text-xs leading-none text-zinc-100 outline-none focus:ring-0 md:w-32 md:flex-none md:text-sm"
        placeholder="Select Date.."
        type="text"
        x-ref="datePicker"
    />
</div>
