<div class="flex min-w-[10rem] flex-1 items-center gap-2 sm:min-w-[7.5rem] sm:gap-1.5 lg:min-w-[6.5rem]">
    <flux:icon
        name="flag"
        class="size-4 shrink-0 text-zinc-400 sm:size-3.5"
    />
    <flux:select
        size="sm"
        wire:model.live="filters.priority"
        class="min-w-0 flex-1 text-xs"
    >
        <flux:select.option value="">All Priorities</flux:select.option>
        <flux:select.option value="high">High</flux:select.option>
        <flux:select.option value="medium">Medium</flux:select.option>
        <flux:select.option value="low">Low</flux:select.option>
    </flux:select>
</div>
