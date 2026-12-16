<?php

namespace App\Livewire;

use App\Application\Tasks\TaskActions;
use App\Application\Tasks\TaskFilters;
use App\Application\Tasks\TaskQuery;
use App\Livewire\Attributes\Url;
use App\Models\User;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\Auth;
use Livewire\Attributes\Modelable;
use Livewire\Attributes\On;
use Livewire\Component;
use Livewire\WithoutUrlPagination;
use Livewire\WithPagination;

class TaskList extends Component
{
    use WithoutUrlPagination;
    use WithPagination;

    private const PER_PAGE = 20;

    /**
     * The current page, kept in the URL (requirements §5.3). Page 1 is
     * omitted so the default URL stays clean, and every page change replaces
     * the current history entry instead of adding one.
     */
    #[Url(as: 'page', except: '1')]
    public string $page = '1';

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

    /**
     * Seed the paginator from the URL page and normalize unusable values to
     * page 1 (requirements §5.3).
     */
    public function mount(): void
    {
        $this->page = $this->normalizePage($this->page);
        $this->paginators['page'] = (int) $this->page;
    }

    /**
     * Mirror pagination actions (next/previous/page/reset) into the URL
     * property so they replace the current history entry.
     */
    public function updatedPaginators(mixed $value, ?string $pageName = null): void
    {
        if ($pageName !== 'page') {
            return;
        }

        $this->page = $this->normalizePage($value);
    }

    /**
     * Keep the paginator in sync when the URL-bound page changes directly.
     */
    public function updatedPage(mixed $value): void
    {
        $this->page = $this->normalizePage($value);
        $this->paginators['page'] = (int) $this->page;
    }

    private function normalizePage(mixed $value): string
    {
        $page = filter_var($value, FILTER_VALIDATE_INT);

        return (string) ($page === false || $page < 1 ? 1 : $page);
    }

    public function updatedFilters(): void
    {
        $this->resetPage();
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

    private function taskQuery(): HasMany
    {
        return app(TaskQuery::class)
            ->forUser(Auth::user(), $this->currentFilters());
    }

    public function toggleComplete(int $taskId): void
    {
        /** @var User $user */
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

        $this->dispatch('task-list-updated')->to(Tasks::class);
    }

    public function delete(int $taskId): void
    {
        app(TaskActions::class)->delete(Auth::user(), $taskId);

        $this->dispatch('task-list-updated')->to(Tasks::class);
    }

    #[On('task-saved')]
    public function refresh(): void
    {
        // The list is rebuilt in render(); this listener only makes sure the
        // component re-renders when a task is saved.
    }

    #[On('filters-updated')]
    public function refreshFilters(array $filters): void
    {
        $this->filters = $filters;

        $this->resetPage();
    }

    public function render()
    {
        $tasks = $this->taskQuery()->paginate(self::PER_PAGE);

        // A stale page (for example after deleting the last task on it) shows
        // the last page instead of an empty list (requirements §5.3).
        if ($tasks->currentPage() > $tasks->lastPage()) {
            $this->paginators['page'] = $tasks->lastPage();
            $this->page = (string) $tasks->lastPage();
            $tasks = $this->taskQuery()->paginate(self::PER_PAGE);
        }

        return view('livewire.task-list', ['tasks' => $tasks]);
    }
}
