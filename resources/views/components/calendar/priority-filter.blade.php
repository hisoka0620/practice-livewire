<div class="flex min-w-[10rem] flex-1 items-center gap-2 sm:min-w-[6rem] sm:gap-1 lg:min-w-[6.5rem]">
    <flux:icon
        name="flag"
        class="size-4 shrink-0 text-zinc-400 sm:size-3.5"
    />
    <flux:select
        size="sm"
        wire:model.live="filters.priority"
        class="min-w-0 flex-1 text-xs"
    >
        @foreach (\App\Enums\TaskPriority::calendarOptions() as $value => $label)
            <flux:select.option value="{{ $value }}">
                {{ $label }}
            </flux:select.option>
        @endforeach
    </flux:select>
</div>
