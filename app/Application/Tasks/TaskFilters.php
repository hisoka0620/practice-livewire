<?php

namespace App\Application\Tasks;

use App\Enums\TaskCompletedFilter;
use App\Enums\TaskDueFilter;
use App\Enums\TaskPriority;
use App\Enums\TaskSort;
use App\Enums\TaskSortDirection;
use App\Enums\TaskStatusFilter;

final readonly class TaskFilters
{
    public function __construct(
        public string $search = '',
        public TaskPriority $priority = TaskPriority::All,
        public TaskStatusFilter $status = TaskStatusFilter::All,
        public ?TaskSort $sort = null,
        public TaskSortDirection $direction = TaskSortDirection::Asc,
        public ?TaskDueFilter $due = null,
        public ?TaskCompletedFilter $completed = null,
    ) {}

    public static function fromLivewire(
        string $priority,
        string $taskStatus,
        string $search = '',
        string $sort = '',
        string $direction = '',
        string $due = '',
        string $completed = '',
    ): self {
        return new self(
            search: $search,
            priority: TaskPriority::tryFrom($priority)
            ?? TaskPriority::All,
            status: TaskStatusFilter::tryFrom($taskStatus)
            ?? TaskStatusFilter::All,
            sort: TaskSort::tryFrom($sort),
            direction: TaskSortDirection::tryFrom($direction)
            ?? TaskSortDirection::Asc,
            due: TaskDueFilter::tryFrom($due),
            completed: TaskCompletedFilter::tryFrom($completed),
        );
    }
}
