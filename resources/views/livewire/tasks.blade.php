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
        class="sticky top-0 z-10 border-b border-zinc-700 bg-zinc-800/90 backdrop-blur"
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
                <div class="rounded-md border border-red-500/30 bg-red-950/70 px-4 py-3 text-sm text-red-100">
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

    {{-- ================= Task List ================= --}}
    <livewire:task-list
        wire:key="task-list"
        wire:model.live="filters"
        :sort="$sort"
    />
</div>
