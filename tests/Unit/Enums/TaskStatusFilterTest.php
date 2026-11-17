<?php

use App\Enums\TaskStatusFilter;

it('provides status filter options', function () {
    expect(TaskStatusFilter::options())->toBe([
        '' => 'All',
        'done' => 'Done',
        'incomplete' => 'Incomplete',
        'overdue' => 'Overdue',
    ]);
});
