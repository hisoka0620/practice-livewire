<?php

use App\Enums\TaskPriority;

it('provides priority filter options in the required order', function () {
    expect(TaskPriority::options())->toBe([
        '' => 'All',
        'low' => 'Low',
        'medium' => 'Medium',
        'high' => 'High',
    ]);
});

it('provides calendar filter options in legend order', function () {
    expect(TaskPriority::calendarOptions())->toBe([
        '' => 'All Priorities',
        'high' => 'High',
        'medium' => 'Medium',
        'low' => 'Low',
    ]);
});
