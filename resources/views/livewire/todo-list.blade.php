<div
    @class([
        'mx-auto',
        'w-full px-1 sm:px-4' => $view === 'calendar',
        'max-w-6xl px-4' => $view !== 'calendar',
    ])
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
        @class([
            'border-b border-zinc-700 bg-zinc-800/90 backdrop-blur',
            'sticky top-0 z-10' => $view === 'list',
        ])
    >
        <div class="space-y-2 py-2">

            {{-- Give the title row breathing room: the calendar-view wrapper only
                 carries px-1, which leaves the heading flush against the panel edge --}}
            <div @class([
                'flex items-center justify-between',
                'px-2 sm:px-0' => $view === 'calendar',
            ])>
                <flux:heading
                    size="xl"
                    level="1"
                >
                    Todo List
                </flux:heading>

                <x-tasks.create-button />
            </div>

            <livewire:task-filters-bar
                wire:model.live="filters"
                wire:key="task-filters-bar-{{ $view }}"
                :showFilters="$view === 'list'"
            />

            {{-- View switcher is available in both modes --}}
            <div class="flex justify-end">
                <flux:button.group>
                    <flux:button
                        size="sm"
                        wire:click="changeView('list')"
                        :variant="$view === 'list' ? 'filled' : 'ghost'"
                    >
                        List
                    </flux:button>
                    <flux:button
                        size="sm"
                        wire:click="changeView('calendar')"
                        :variant="$view === 'calendar' ? 'filled' : 'ghost'"
                    >
                        Calendar
                    </flux:button>
                </flux:button.group>
            </div>

            <!-- Overdue Tasks Notification -->
            @if ($overdueTasksCount > 0 && $filters['taskStatus'] !== 'expired')
                <div class="rounded-md border border-red-500/30 bg-red-950/70 px-4 py-3 text-sm text-red-100">
                    <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <p>
                            You have {{ $overdueTasksCount }} overdue task{{ $overdueTasksCount === 1 ? '' : 's' }}.
                            Please review them with priority.
                        </p>
                        <flux:button
                            size="sm"
                            color="red"
                            wire:click="$set('filters.taskStatus', 'expired')"
                        >
                            Show Expired Tasks
                        </flux:button>
                    </div>
                </div>
            @endif
        </div>
    </div>

    {{-- ================= Task List ================= --}}
    @if ($view === 'list')
        <livewire:task-list
            wire:key="task-list"
            wire:model.live="filters"
            :sort="$sort"
        />
    @endif

    {{-- ================= Calendar ================= --}}
    @if ($view === 'calendar')
        <livewire:calendar-view
            wire:key="calendar-view"
            wire:model.live="filters"
        />
    @endif
</div>
