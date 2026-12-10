<?php

use App\Application\Tasks\TaskFilters;
use App\Enums\TaskPriority;
use App\Enums\TaskSort;
use App\Enums\TaskSortDirection;
use App\Enums\TaskStatusFilter;

it('converts Livewire values into enums', function () {
    $filters = TaskFilters::fromLivewire(
        search: 'meeting',
        priority: 'high',
        taskStatus: 'incomplete',
        sort: 'deadline',
        direction: 'desc',
    );

    expect($filters->search)->toBe('meeting')
        ->and($filters->priority)->toBe(TaskPriority::High)
        ->and($filters->status)->toBe(TaskStatusFilter::Incomplete)
        ->and($filters->sort)->toBe(TaskSort::Deadline)
        ->and($filters->direction)->toBe(TaskSortDirection::Desc);
});

it('falls back to default values for invalid input', function () {
    $filters = TaskFilters::fromLivewire(
        search: '',
        priority: 'invalid',
        taskStatus: 'invalid',
        sort: 'invalid',
        direction: 'invalid',
    );

    expect($filters->priority)->toBe(TaskPriority::All)
        ->and($filters->status)->toBe(TaskStatusFilter::All)
        ->and($filters->sort)->toBeNull()
        ->and($filters->direction)->toBe(TaskSortDirection::Asc);
});

it('defaults the direction to ascending when it is omitted', function () {
    $filters = TaskFilters::fromLivewire(
        search: '',
        priority: '',
        taskStatus: '',
        sort: 'created',
    );

    expect($filters->sort)->toBe(TaskSort::Created)
        ->and($filters->direction)->toBe(TaskSortDirection::Asc);
});

it('maps sort values to their table columns', function () {
    expect(TaskSort::Deadline->column())->toBe('deadline')
        ->and(TaskSort::Created->column())->toBe('created_at');
});
