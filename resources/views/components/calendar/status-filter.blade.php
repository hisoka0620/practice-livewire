<div class="flex min-w-[10rem] flex-1 items-center gap-2 sm:min-w-[7.5rem] sm:gap-1.5 lg:min-w-[6.5rem]">
    <flux:icon
        name="check-circle"
        class="size-4 shrink-0 text-zinc-400 sm:size-3.5"
    />
    <flux:select
        size="sm"
        wire:model.live="filters.taskStatus"
        class="min-w-0 flex-1 text-xs"
    >
        <flux:select.option value="">All Statuses</flux:select.option>
        <flux:select.option value="incomplete">Incomplete</flux:select.option>
        <flux:select.option value="overdue">Overdue</flux:select.option>
        <flux:select.option value="done">Done</flux:select.option>
    </flux:select>
</div>
