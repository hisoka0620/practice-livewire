<?php

use App\Enums\TaskStatusFilter;

it('provides status filter options in the required order', function () {
    expect(TaskStatusFilter::options())->toBe([
        '' => 'All',
        'incomplete' => 'Incomplete',
        'overdue' => 'Overdue',
        'todo' => 'To do',
        'in_progress' => 'In progress',
        'done' => 'Done',
    ]);
});

it('provides the calendar status filter options', function () {
    expect(TaskStatusFilter::calendarOptions())->toBe([
        '' => 'All Statuses',
        'incomplete' => 'Incomplete',
        'overdue' => 'Overdue',
        'done' => 'Done',
    ]);
});
