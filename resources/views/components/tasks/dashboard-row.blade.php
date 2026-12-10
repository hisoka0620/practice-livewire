<button
    type="button"
    data-dashboard-row
    wire:click="$dispatchTo('task-modal', 'open-task-modal', { taskId: {{ $task->id }} })"
    class="flex w-full cursor-pointer items-center gap-3 rounded-md border border-zinc-200 bg-white px-3 py-2 text-left transition hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-sky-500 dark:border-zinc-700 dark:bg-zinc-800 dark:hover:bg-zinc-700"
>
    <span @class(['size-2 shrink-0 rounded-full', $presenter->priorityDotClasses()])></span>

    <span class="min-w-0 flex-1">
        <span class="block truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
            {{ $task->title }}
        </span>
        <span @class([
            'block text-xs',
            'text-red-600 dark:text-red-300' => $presenter->visualStatus() === 'overdue',
            'text-zinc-500 dark:text-zinc-400' => $presenter->visualStatus() !== 'overdue',
        ])>
            {{ $presenter->deadlineLabel() }}
            @if ($presenter->deadlineHumanDiff())
                ({{ $presenter->deadlineHumanDiff() }})
            @endif
        </span>
    </span>

    @if ($badge = $presenter->badge())
        <flux:badge
            size="sm"
            variant="subtle"
            :color="$badge['color']"
        >
            {{ $badge['label'] }}
        </flux:badge>
    @endif
</button>
