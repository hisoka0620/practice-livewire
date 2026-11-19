<?php

namespace App\Livewire;

use App\Application\Tasks\TaskActions;
use App\Application\Tasks\TaskFilters;
use App\Application\Tasks\TaskQuery;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\Auth;
use Livewire\Attributes\Modelable;
use Livewire\Attributes\On;
use Livewire\Component;

class TaskList extends Component
{
    public Collection $tasks;

    #[Modelable]
    public array $filters = [
        'search' => '',
        'priority' => '',
        'taskStatus' => '',
        'sort' => '',
        'direction' => '',
        'due' => '',
        'completed' => '',
    ];

    /**
     * The completion state to restore when the Undo button is pressed
     * (§4.5): the task id and title, and the status / completion time that
     * existed right before it was completed.
     *
     * @var array{taskId: int, title: string, status: string, completedAt: ?string}|null
     */
    public ?array $undoState = null;

    public bool $showUndoToast = false;

    public function mount(): void
    {
        $this->loadTasks();
    }

    public function updatedFilters(): void
    {
        $this->loadTasks();
    }

    private function currentFilters(): TaskFilters
    {
        return TaskFilters::fromLivewire(
            search: $this->filters['search'] ?? '',
            priority: $this->filters['priority'] ?? '',
            taskStatus: $this->filters['taskStatus'] ?? '',
            sort: $this->filters['sort'] ?? '',
            direction: $this->filters['direction'] ?? '',
            due: $this->filters['due'] ?? '',
            completed: $this->filters['completed'] ?? '',
        );
    }

    private function loadTasks(): void
    {
        $this->tasks = app(TaskQuery::class)
            ->forUser(Auth::user(), $this->currentFilters())
            ->get();
    }

    public function toggleComplete(int $taskId): void
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();
        $task = $user->tasks()->findOrFail($taskId);

        // Capture the completion state before toggling so the Undo button
        // can restore the exact previous status and completion time (§4.5).
        $previousState = [
            'taskId' => $task->id,
            'title' => $task->title,
            'status' => $task->status->value,
            'completedAt' => $task->completed_at?->format('Y-m-d\TH:i:s'),
        ];

        $task = app(TaskActions::class)->toggleCompletion($user, $taskId);

        $this->loadTasks();
        $this->dispatch('task-list-updated')->to(Tasks::class);

        // The toast is only shown when a completion just happened — not when
        // a completion is reverted (§4.5).
        $this->undoState = $task->is_completed ? $previousState : null;
        $this->showUndoToast = $task->is_completed;
    }

    public function undoComplete(): void
    {
        if ($this->undoState === null) {
            return;
        }

        app(TaskActions::class)->undoCompletion(
            Auth::user(),
            $this->undoState['taskId'],
            $this->undoState['status'],
            $this->undoState['completedAt'],
        );

        $this->undoState = null;
        $this->showUndoToast = false;

        $this->loadTasks();
        $this->dispatch('task-list-updated')->to(Tasks::class);
    }

    public function delete(int $taskId): void
    {
        app(TaskActions::class)->delete(Auth::user(), $taskId);

        $this->loadTasks();
        $this->dispatch('task-list-updated')->to(Tasks::class);
    }

    #[On('task-saved')]
    public function refresh(): void
    {
        $this->loadTasks();
    }

    #[On('filters-updated')]
    public function refreshFilters(array $filters): void
    {
        $this->filters = $filters;

        $this->loadTasks();
    }

    public function render()
    {
        return view('livewire.task-list');
    }
}
