<button
    type="button"
    aria-label="Clear Filters"
    x-show="hasFilter"
    x-cloak
    x-transition.opacity.duration.150ms
    wire:click="clearFilters"
    class="flex h-8 w-full items-center justify-center gap-1 rounded-md border border-zinc-300 bg-zinc-100 px-3 text-xs text-zinc-600 transition hover:border-zinc-400 hover:bg-zinc-200/70 hover:text-zinc-900 dark:border-zinc-600 dark:bg-zinc-800/70 dark:text-zinc-300 dark:hover:border-zinc-500 dark:hover:bg-zinc-700/70 dark:hover:text-zinc-100 sm:h-7 sm:w-auto sm:px-2"
>
    <flux:icon
        name="x-mark"
        class="size-3.5"
    />
    <span class="sm:sr-only">Clear Filters</span>
</button>
