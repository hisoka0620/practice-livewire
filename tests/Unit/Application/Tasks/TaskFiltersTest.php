<?php

use App\Application\Tasks\TaskFilters;
use App\Enums\TaskPriority;
use App\Enums\TaskSort;
use App\Enums\TaskStatusFilter;

it('converts Livewire values into enums', function () {
    $filters = TaskFilters::fromLivewire(
        search: 'meeting',
        priority: 'high',
        taskStatus: 'incomplete',
        sort: 'deadline',
    );

    expect($filters->search)->toBe('meeting')
        ->and($filters->priority)->toBe(TaskPriority::High)
        ->and($filters->status)->toBe(TaskStatusFilter::Incomplete)
        ->and($filters->sort)->toBe(TaskSort::Deadline);
});

it('falls back to default values for invalid input', function () {
    $filters = TaskFilters::fromLivewire(
        search: '',
        priority: 'invalid',
        taskStatus: 'invalid',
        sort: 'invalid',
    );

    expect($filters->priority)->toBe(TaskPriority::All)
        ->and($filters->status)->toBe(TaskStatusFilter::All)
        ->and($filters->sort)->toBe(TaskSort::None);
});

it('accepts the descending prefix and the created sort value', function () {
    $filters = TaskFilters::fromLivewire(
        search: '',
        priority: '',
        taskStatus: '',
        sort: '-created',
    );

    expect($filters->sort)->toBe(TaskSort::CreatedDesc)
        ->and($filters->sort->column())->toBe('created_at')
        ->and($filters->sort->direction())->toBe('desc')
        ->and(TaskSort::DeadlineDesc->column())->toBe('deadline')
        ->and(TaskSort::DeadlineDesc->direction())->toBe('desc')
        ->and(TaskSort::Created->direction())->toBe('asc');
});
