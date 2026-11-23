<?php

namespace App\Livewire;

use App\Application\Tasks\TaskQuery;
use App\Enums\TaskCompletedFilter;
use App\Enums\TaskDueFilter;
use App\Enums\TaskPriority;
use App\Enums\TaskSort;
use App\Enums\TaskSortDirection;
use App\Enums\TaskStatusFilter;
use App\Livewire\Attributes\Url;
use Illuminate\Support\Facades\Auth;
use Livewire\Attributes\On;
use Livewire\Component;

class Tasks extends Component
{
    public int $overdueTasksCount = 0;

    #[Url(as: 'q', except: '')]
    public string $search = '';

    #[Url(except: '')]
    public string $priority = '';

    #[Url(as: 'status', except: '')]
    public string $taskStatus = '';

    #[Url(except: '')]
    public string $due = '';

    #[Url(except: '')]
    public string $completed = '';

    public array $filters = [
        'search' => '',
        'priority' => '',
        'taskStatus' => '',
        'sort' => '',
        'direction' => '',
        'due' => '',
        'completed' => '',
    ];

    #[Url(except: '')]
    public string $sort = '';

    #[Url(except: '')]
    public string $direction = '';

    /**
     * Load tasks when the component is initialized
     */
    public function mount(): void
    {
        $this->syncUrlStateToFilters();
        $this->loadOverdueTasksCount();
    }

    private function syncUrlStateToFilters(): void
    {
        $this->normalizeUrlState();
        $this->syncFiltersFromURL();
    }

    /**
     * Replace invalid URL values with their defaults so the URL never keeps
     * a value the screen cannot use (requirements §5.3).
     */
    private function normalizeUrlState(): void
    {
        if (TaskPriority::tryFrom($this->priority) === null) {
            $this->priority = '';
        }

        if (TaskStatusFilter::tryFrom($this->taskStatus) === null) {
            $this->taskStatus = '';
        }

        if (TaskDueFilter::tryFrom($this->due) === null) {
            $this->due = '';
        }

        if (TaskCompletedFilter::tryFrom($this->completed) === null) {
            $this->completed = '';
        }

        if (TaskSort::tryFrom($this->sort) === null) {
            $this->sort = '';
        }

        if (TaskSortDirection::tryFrom($this->direction) === null) {
            $this->direction = '';
        }

        // `direction` is meaningful only together with `sort`.
        if ($this->sort === '') {
            $this->direction = '';
        }

        // The default sort (created, newest first) is encoded by omitting
        // both parameters (requirements §5.3).
        if (
            $this->sort === TaskSort::Created->value
            && $this->direction === TaskSortDirection::Desc->value
        ) {
            $this->sort = '';
            $this->direction = '';
        }
    }

    private function syncFiltersFromURL(): void
    {
        $this->filters = [
            'search' => $this->search,
            'priority' => $this->priority,
            'taskStatus' => $this->taskStatus,
            'sort' => $this->sort,
            'direction' => $this->direction,
            'due' => $this->due,
            'completed' => $this->completed,
        ];
    }

    private function applyFiltersToURL(): void
    {
        $this->search = $this->filters['search'] ?? '';
        $this->priority = $this->filters['priority'] ?? '';
        $this->taskStatus = $this->filters['taskStatus'] ?? '';
        $this->sort = $this->filters['sort'] ?? '';
        $this->direction = $this->filters['direction'] ?? '';
        $this->due = $this->filters['due'] ?? '';
        $this->completed = $this->filters['completed'] ?? '';
    }

    private function loadOverdueTasksCount(): void
    {
        $this->overdueTasksCount = app(TaskQuery::class)
            ->overdueCount(Auth::user());
    }

    #[On('task-list-updated')]
    public function refreshOverdueTasksCount(): void
    {
        $this->loadOverdueTasksCount();
    }

    /**
     * Runs when filters.priority, filters.taskStatus, filters.search,
     * filters.sort, or filters.direction changes.
     */
    public function updatedFilters(mixed $value, ?string $key = null): void
    {
        $this->applyFiltersToURL();
    }

    /**
     * When the URL parameter is changed by external operations
     */
    public function updatedSearch(): void
    {
        $this->syncUrlStateToFilters();
    }

    public function updatedPriority(): void
    {
        $this->syncUrlStateToFilters();
    }

    public function updatedTaskStatus(): void
    {
        $this->syncUrlStateToFilters();
    }

    public function updatedSort(): void
    {
        $this->syncUrlStateToFilters();
    }

    public function updatedDirection(): void
    {
        $this->syncUrlStateToFilters();
    }

    public function updatedDue(): void
    {
        $this->syncUrlStateToFilters();
    }

    public function updatedCompleted(): void
    {
        $this->syncUrlStateToFilters();
    }

    /**
     * Chips for URL-only conditions and for a valid status value that the
     * Status dropdown does not list (requirements §5.3).
     *
     * @return array<int, array{key: string, label: string, remove: string}>
     */
    public function filterChips(): array
    {
        $chips = [];

        $status = TaskStatusFilter::tryFrom((string) ($this->filters['taskStatus'] ?? ''));

        if ($status !== null && ! array_key_exists($status->value, TaskStatusFilter::options())) {
            $chips[] = [
                'key' => 'status',
                'label' => $status->label(),
                'remove' => 'removeStatusFilter',
            ];
        }

        $due = TaskDueFilter::tryFrom((string) ($this->filters['due'] ?? ''));

        if ($due !== null) {
            $chips[] = [
                'key' => 'due',
                'label' => $due->label(),
                'remove' => 'removeDueFilter',
            ];
        }

        $completed = TaskCompletedFilter::tryFrom((string) ($this->filters['completed'] ?? ''));

        if ($completed !== null) {
            $chips[] = [
                'key' => 'completed',
                'label' => $completed->label(),
                'remove' => 'removeCompletedFilter',
            ];
        }

        return $chips;
    }

    public function removeStatusFilter(): void
    {
        $this->filters['taskStatus'] = '';
        $this->syncRemovedFilter();
    }

    public function removeDueFilter(): void
    {
        $this->filters['due'] = '';
        $this->syncRemovedFilter();
    }

    public function removeCompletedFilter(): void
    {
        $this->filters['completed'] = '';
        $this->syncRemovedFilter();
    }

    private function syncRemovedFilter(): void
    {
        $this->applyFiltersToURL();
        $this->dispatch('filters-updated', filters: $this->filters)->to(TaskList::class);
    }

    public function openCreateTaskModal(): void
    {
        $this->dispatch('open-task-modal')->to(TaskModal::class);
    }

    /**
     * Refresh after a task is saved
     */
    #[On('task-saved')]
    public function refresh(): void
    {
        $this->loadOverdueTasksCount();
    }

    public function render()
    {
        return view('livewire.tasks');
    }
}
