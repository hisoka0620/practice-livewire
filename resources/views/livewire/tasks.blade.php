<div
    class="mx-auto max-w-6xl px-4"
    x-data="{ headerHeight: 0 }"
    x-init="const updateHeaderHeight = () => {
        headerHeight = $refs.todoHeader.offsetHeight
    }

    const observer = new ResizeObserver(updateHeaderHeight)

    observer.observe($refs.todoHeader)
    updateHeaderHeight()"
    x-bind:style="`--todo-header-height: ${headerHeight}px`"
>

    {{-- Notification Banner --}}
    <livewire:push-notification-banner />
    {{-- The task modal is mounted once in the app shell layout. --}}

    {{-- ================= Header ================= --}}
    <div
        x-ref="todoHeader"
        class="sticky top-0 z-10 border-b border-zinc-200 bg-white/90 backdrop-blur dark:border-zinc-700 dark:bg-zinc-800/90"
    >
        <div class="space-y-2 py-2">

            <div class="flex items-center justify-between">
                <flux:heading
                    size="xl"
                    level="1"
                >
                    Tasks
                </flux:heading>

                <x-tasks.create-button />
            </div>

            <livewire:task-filters-bar
                wire:model.live="filters"
                wire:key="task-filters-bar"
            />

            <!-- Overdue Tasks Notification -->
            @if ($overdueTasksCount > 0 && $filters['taskStatus'] !== 'overdue')
                <div class="rounded-md border border-red-500/30 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-950/70 dark:text-red-100">
                    <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <p>
                            You have {{ $overdueTasksCount }} overdue task{{ $overdueTasksCount === 1 ? '' : 's' }}.
                            Please review them with priority.
                        </p>
                        <flux:button
                            size="sm"
                            color="red"
                            wire:click="$set('filters.taskStatus', 'overdue')"
                        >
                            Show Overdue Tasks
                        </flux:button>
                    </div>
                </div>
            @endif
        </div>
    </div>

    {{-- ================= URL-only filter chips ================= --}}
    @if ($chips = $this->filterChips())
        <div class="flex flex-wrap items-center gap-2 pt-2">
            @foreach ($chips as $chip)
                <button
                    type="button"
                    wire:key="filter-chip-{{ $chip['key'] }}"
                    wire:click="{{ $chip['remove'] }}"
                    class="inline-flex cursor-pointer items-center gap-1 rounded-full border border-zinc-300 bg-zinc-100 px-3 py-1 text-xs font-medium text-zinc-700 transition hover:bg-zinc-200 dark:border-zinc-600 dark:bg-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-600"
                >
                    <span>{{ $chip['label'] }}</span>
                    <flux:icon
                        name="x-mark"
                        variant="micro"
                    />
                </button>
            @endforeach
        </div>
    @endif

    {{-- ================= Task List ================= --}}
    <livewire:task-list
        wire:key="task-list"
        wire:model.live="filters"
    />
</div>
