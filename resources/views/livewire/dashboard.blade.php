<div class="mx-auto max-w-6xl space-y-4 px-4 py-4">
    <flux:heading
        size="xl"
        level="1"
    >
        Dashboard
    </flux:heading>

    <div class="flex w-full flex-1 flex-col gap-4">
        {{-- Summary cards (§4.6, §5.4) --}}
        <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <a
                href="{{ route('tasks', ['status' => 'overdue']) }}"
                wire:navigate
                @class([
                    'rounded-lg border bg-white p-4 transition hover:bg-zinc-50 dark:bg-zinc-800 dark:hover:bg-zinc-700',
                    'border-zinc-200 dark:border-zinc-700' => $summary['overdue'] === 0,
                    'border-red-400/60 bg-red-50 dark:border-red-400/40 dark:bg-red-950/20' => $summary['overdue'] > 0,
                ])
            >
                <div @class([
                    'text-sm',
                    'text-red-600 dark:text-red-300' => $summary['overdue'] > 0,
                    'text-zinc-500 dark:text-zinc-400' => $summary['overdue'] === 0,
                ])>
                    Overdue
                </div>
                <div class="mt-1 text-2xl font-semibold text-zinc-900 dark:text-zinc-100">
                    {{ $summary['overdue'] }}
                </div>
            </a>

            <a
                href="{{ route('tasks', ['due' => 'today']) }}"
                wire:navigate
                class="rounded-lg border border-zinc-200 bg-white p-4 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:hover:bg-zinc-700"
            >
                <div class="text-sm text-zinc-500 dark:text-zinc-400">Due today</div>
                <div class="mt-1 text-2xl font-semibold text-zinc-900 dark:text-zinc-100">
                    {{ $summary['dueToday'] }}
                </div>
            </a>

            <a
                href="{{ route('tasks', ['status' => 'incomplete']) }}"
                wire:navigate
                class="rounded-lg border border-zinc-200 bg-white p-4 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:hover:bg-zinc-700"
            >
                <div class="text-sm text-zinc-500 dark:text-zinc-400">Incomplete</div>
                <div class="mt-1 text-2xl font-semibold text-zinc-900 dark:text-zinc-100">
                    {{ $summary['incomplete'] }}
                </div>
            </a>

            <a
                href="{{ route('tasks', ['status' => 'done', 'completed' => 'week']) }}"
                wire:navigate
                class="rounded-lg border border-zinc-200 bg-white p-4 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:hover:bg-zinc-700"
            >
                <div class="text-sm text-zinc-500 dark:text-zinc-400">Completed this week</div>
                <div class="mt-1 text-2xl font-semibold text-zinc-900 dark:text-zinc-100">
                    {{ $summary['completedWeek'] }}
                </div>
            </a>
        </div>

        {{-- Lists (§4.6) --}}
        <div class="grid gap-4 lg:grid-cols-3">
            <section class="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-700 dark:bg-zinc-800">
                <a
                    href="{{ route('tasks', ['status' => 'overdue']) }}"
                    wire:navigate
                    class="inline-flex items-center gap-1 text-sm font-semibold text-zinc-900 transition hover:text-sky-600 dark:text-zinc-100 dark:hover:text-sky-300"
                >
                    Overdue
                </a>

                <div class="mt-3 space-y-2">
                    @forelse ($lists['overdue'] as $task)
                        <x-tasks.dashboard-row :$task :key="$task->id" />
                    @empty
                        <p class="text-sm text-zinc-500 dark:text-zinc-400">No overdue tasks</p>
                    @endforelse
                </div>
            </section>

            <section class="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-700 dark:bg-zinc-800">
                <a
                    href="{{ route('tasks', ['due' => 'today']) }}"
                    wire:navigate
                    class="inline-flex items-center gap-1 text-sm font-semibold text-zinc-900 transition hover:text-sky-600 dark:text-zinc-100 dark:hover:text-sky-300"
                >
                    Due today
                </a>

                <div class="mt-3 space-y-2">
                    @forelse ($lists['dueToday'] as $task)
                        <x-tasks.dashboard-row :$task :key="$task->id" />
                    @empty
                        <p class="text-sm text-zinc-500 dark:text-zinc-400">No tasks due today</p>
                    @endforelse
                </div>
            </section>

            <section class="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-700 dark:bg-zinc-800">
                <a
                    href="{{ route('tasks', ['due' => 'next7']) }}"
                    wire:navigate
                    class="inline-flex items-center gap-1 text-sm font-semibold text-zinc-900 transition hover:text-sky-600 dark:text-zinc-100 dark:hover:text-sky-300"
                >
                    Next 7 days
                </a>

                <div class="mt-3 space-y-2">
                    @forelse ($lists['next7'] as $task)
                        <x-tasks.dashboard-row :$task :key="$task->id" />
                    @empty
                        <p class="text-sm text-zinc-500 dark:text-zinc-400">No tasks in the next 7 days</p>
                    @endforelse
                </div>
            </section>
        </div>

        {{-- Priority breakdown (§4.6) --}}
        <section class="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-700 dark:bg-zinc-800">
            <h2 class="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Incomplete by priority
            </h2>

            <div class="mt-3 grid grid-cols-3 gap-3">
                <div class="rounded-md border border-zinc-200 p-3 dark:border-zinc-700">
                    <div class="flex items-center gap-2 text-sm text-zinc-500 dark:text-zinc-400">
                        <span class="size-2 rounded-full bg-priority-high"></span>
                        High
                    </div>
                    <div class="mt-1 text-xl font-semibold text-zinc-900 dark:text-zinc-100">
                        {{ $priorityCounts['high'] }}
                    </div>
                </div>

                <div class="rounded-md border border-zinc-200 p-3 dark:border-zinc-700">
                    <div class="flex items-center gap-2 text-sm text-zinc-500 dark:text-zinc-400">
                        <span class="size-2 rounded-full bg-priority-medium"></span>
                        Medium
                    </div>
                    <div class="mt-1 text-xl font-semibold text-zinc-900 dark:text-zinc-100">
                        {{ $priorityCounts['medium'] }}
                    </div>
                </div>

                <div class="rounded-md border border-zinc-200 p-3 dark:border-zinc-700">
                    <div class="flex items-center gap-2 text-sm text-zinc-500 dark:text-zinc-400">
                        <span class="size-2 rounded-full bg-priority-low"></span>
                        Low
                    </div>
                    <div class="mt-1 text-xl font-semibold text-zinc-900 dark:text-zinc-100">
                        {{ $priorityCounts['low'] }}
                    </div>
                </div>
            </div>
        </section>
    </div>
</div>
