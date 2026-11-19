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
