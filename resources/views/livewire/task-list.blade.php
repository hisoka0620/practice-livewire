<div>
    <div
        class="top-(--todo-header-height) sticky z-10 mb-2 grid grid-cols-5 gap-2 rounded-md bg-zinc-200 px-4 py-2 text-center text-sm font-semibold text-zinc-600 dark:bg-zinc-700 dark:text-zinc-300">
        <div>Title</div>
        <div>Description</div>
        <div>Priority</div>
        <div>Deadline</div>
        <div>Actions</div>
    </div>
    {{-- ================= Task List ================= --}}
    <div class="mt-2 space-y-2">
        @if ($tasks->isEmpty())
            <x-tasks.task-not-found />
        @else
            @foreach ($tasks as $task)
                <x-tasks.task
                    :$task
                    :search="$filters['search'] ?? ''"
                    :key="$task->id"
                />
            @endforeach
        @endif
    </div>

    {{ $tasks->links('livewire.task-pagination') }}

    {{-- Undo toast, §4.5: shown right after completing a task, auto-dismissed
         after about 5 seconds unless the pointer hovers over it. --}}
    @if ($showUndoToast && $undoState !== null)
        <div
            wire:key="undo-toast-{{ $undoState['taskId'] }}"
            x-data="{
                timer: null,
                start() {
                    clearTimeout(this.timer);
                    this.timer = setTimeout(() => this.dismiss(), 5000);
                },
                dismiss() {
                    clearTimeout(this.timer);
                    this.visible = false;
                    $wire.set('showUndoToast', false);
                },
            }"
            x-init="start()"
            x-show="visible"
            x-transition.opacity
            @mouseenter="clearTimeout(timer)"
            @mouseleave="start()"
            role="status"
            class="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-md border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-900 shadow-lg dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
        >
            <span>
                {{ $undoState['title'] }} was completed.
            </span>
            <button
                type="button"
                wire:click="undoComplete"
                class="cursor-pointer font-semibold text-sky-600 transition hover:text-sky-700 dark:text-sky-300 dark:hover:text-sky-200"
            >
                Undo
            </button>
        </div>
    @endif
</div>
