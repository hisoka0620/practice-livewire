<div class="flex w-full flex-wrap items-center gap-3">
    <flux:input
        wire:model.live.debounce.500ms="filters.search"
        icon="magnifying-glass"
        placeholder="Search tasks..."
        clearable
        class="min-w-0 flex-1"
    />

    <flux:select
        wire:model.change="filters.priority"
        aria-label="Priority"
        class="w-48! shrink-0"
    >
        @foreach ($this->priorityOptions() as $value => $label)
            <flux:select.option value="{{ $value }}">
                {{ $label }}{{ $value === '' ? ' priorities' : '' }}
            </flux:select.option>
        @endforeach
    </flux:select>

    <flux:select
        wire:model.change="filters.taskStatus"
        aria-label="Status"
        class="w-48! shrink-0"
    >
        @foreach ($this->taskStatusOptions() as $value => $label)
            <flux:select.option value="{{ $value }}">
                {{ $label }}
            </flux:select.option>
        @endforeach
    </flux:select>

    <flux:select
        wire:model.change="sortOption"
        aria-label="Sort"
        class="w-56! shrink-0"
    >
        @foreach ($this->sortOptions() as $value => $label)
            <flux:select.option value="{{ $value }}">
                {{ $label }}
            </flux:select.option>
        @endforeach
    </flux:select>
</div>
