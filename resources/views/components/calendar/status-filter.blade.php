<div class="flex items-center gap-2">
    <flux:icon
        name="check-circle"
        class="size-4 shrink-0 text-zinc-400"
    />
    <flux:select
        size="sm"
        wire:model.live="filters.taskStatus"
        class="min-w-0 flex-1 text-xs"
    >
        <flux:select.option value="">All Statuses</flux:select.option>
        <flux:select.option value="incomplete">Incomplete</flux:select.option>
        <flux:select.option value="expired">Expired</flux:select.option>
        <flux:select.option value="completed">Completed</flux:select.option>
    </flux:select>
</div>
