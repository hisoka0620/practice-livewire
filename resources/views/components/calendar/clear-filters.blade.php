<button
    type="button"
    x-show="hasFilter"
    x-cloak
    x-transition.opacity.duration.150ms
    wire:click="clearFilters"
    class="flex h-8 w-full items-center justify-center gap-1 rounded-md border border-zinc-600 bg-zinc-800/70 px-3 text-xs text-zinc-300 transition hover:border-zinc-500 hover:bg-zinc-700/70 hover:text-zinc-100"
>
    <flux:icon
        name="x-mark"
        class="size-3.5"
    />
    Clear Filters
</button>
