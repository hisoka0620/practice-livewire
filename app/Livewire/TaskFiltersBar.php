<?php

namespace App\Livewire;

use App\Enums\TaskPriority;
use App\Enums\TaskSort;
use App\Enums\TaskSortDirection;
use App\Enums\TaskStatusFilter;
use Livewire\Attributes\Modelable;
use Livewire\Component;

class TaskFiltersBar extends Component
{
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
     * The four-way sort choice shown in the select. The URL keeps `sort` and
     * `direction` as separate parameters (requirements §5.3); this property
     * only maps the pair to the displayed label.
     */
    public string $sortOption = 'created:desc';

    public function mount(): void
    {
        $this->syncSortOption();
    }

    public function updatedFilters(): void
    {
        $this->syncSortOption();
    }

    public function updatedSortOption(string $value): void
    {
        // The default sort is represented by omitting both URL parameters
        // (requirements §5.3).
        if ($value === 'created:desc') {
            $this->filters['sort'] = '';
            $this->filters['direction'] = '';

            return;
        }

        [$sort, $direction] = $this->parseSortOption($value);

        $this->filters['sort'] = $sort;
        $this->filters['direction'] = $direction;
    }

    public function priorityOptions(): array
    {
        return TaskPriority::options();
    }

    public function taskStatusOptions(): array
    {
        return TaskStatusFilter::options();
    }

    /**
     * @return array<string, string>
     */
    public function sortOptions(): array
    {
        return [
            'deadline:asc' => 'Deadline: soonest first',
            'deadline:desc' => 'Deadline: latest first',
            'created:desc' => 'Created: newest first',
            'created:asc' => 'Created: oldest first',
        ];
    }

    private function syncSortOption(): void
    {
        $sort = TaskSort::tryFrom((string) ($this->filters['sort'] ?? ''));
        $direction = TaskSortDirection::tryFrom(
            (string) ($this->filters['direction'] ?? ''),
        ) ?? TaskSortDirection::Asc;

        $this->sortOption = match ($sort) {
            TaskSort::Deadline => 'deadline:'.$direction->value,
            TaskSort::Created => 'created:'.$direction->value,
            null => 'created:desc',
        };
    }

    /**
     * @return array{0: string, 1: string}
     */
    private function parseSortOption(string $value): array
    {
        return match ($value) {
            'deadline:asc' => [TaskSort::Deadline->value, TaskSortDirection::Asc->value],
            'deadline:desc' => [TaskSort::Deadline->value, TaskSortDirection::Desc->value],
            'created:asc' => [TaskSort::Created->value, TaskSortDirection::Asc->value],
            default => [TaskSort::Created->value, TaskSortDirection::Desc->value],
        };
    }

    public function render()
    {
        return view('livewire.task-filters-bar');
    }
}
