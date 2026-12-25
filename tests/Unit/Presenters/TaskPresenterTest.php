<?php

use App\Models\Task;
use App\Presenters\TaskPresenter;
use Illuminate\Support\Carbon;
use Tests\TestCase;

uses(TestCase::class);

afterEach(function () {
    Carbon::setTestNow();
});

it('prepares highlighted task content and visual state', function () {
    Carbon::setTestNow('2026-09-23 12:00:00');

    $task = new Task([
        'title' => 'Prepare report',
        'description' => 'Review the report',
        'priority' => 'high',
        'is_completed' => false,
        'deadline' => '2026-09-23 18:30:00',
    ]);

    $presenter = new TaskPresenter($task, 'report');

    expect($presenter->title())->toContain('<mark')->toContain('report')
        ->and($presenter->description())->toContain('<mark')
        ->and($presenter->priorityLabel())->toBe('High')
        ->and($presenter->priorityBadgeClasses())->toBe([
            'rounded-md px-2 py-1 text-xs font-semibold' => true,
            'bg-priority-high/15 text-orange-700 dark:text-orange-300' => true,
            'bg-priority-medium/15 text-blue-700 dark:text-blue-300' => false,
            'bg-priority-low/15 text-zinc-700 dark:text-zinc-300' => false,
        ])
        ->and($presenter->visualStatus())->toBe('due_soon')
        ->and($presenter->deadlineLabel())->toBe('Sep 23, 6:30 PM')
        ->and($presenter->deadlineHumanDiff())->not->toBeNull()
        ->and($presenter->badge())->toBe(['label' => 'To do', 'color' => null]);
});

it('shows the status badge for each status value (§4.4)', function () {
    $presenter = fn (string $status) => new TaskPresenter(
        new Task(['priority' => 'low', 'status' => $status]),
    );

    expect($presenter('todo')->badge())->toBe(['label' => 'To do', 'color' => null])
        ->and($presenter('in_progress')->badge())->toBe(['label' => 'In progress', 'color' => 'blue'])
        ->and($presenter('done')->badge())->toBe(['label' => 'Done', 'color' => 'green']);
});

it('returns completed row and badge presentation', function () {
    $task = new Task([
        'priority' => 'low',
        'is_completed' => true,
    ]);

    $presenter = new TaskPresenter($task);

    expect($presenter->visualStatus())->toBe('completed')
        ->and($presenter->rowClasses())->toHaveKey('opacity-75', true)
        ->and($presenter->badge())->toBe(['label' => 'Done', 'color' => 'green'])
        ->and($presenter->deadlineHumanDiff())->toBeNull();
});

it('labels an all-day deadline with the date only', function () {
    Carbon::setTestNow('2026-09-23 12:00:00');

    $task = new Task([
        'title' => 'Prepare report',
        'priority' => 'low',
        'is_all_day' => true,
        'deadline' => '2026-09-23 00:00:00',
    ]);

    $presenter = new TaskPresenter($task);

    // §4.4: all-day tasks show "Nov 12 (All day)".
    expect($presenter->deadlineLabel())->toBe('Sep 23 (All day)')
        // An all-day task is on time until the end of its day (§3).
        ->and($presenter->visualStatus())->toBe('due_soon');
});

it('shows an all-day task from yesterday as overdue only after its day ends', function () {
    Carbon::setTestNow('2026-09-23 23:59:00');

    $task = new Task([
        'title' => 'Prepare report',
        'priority' => 'low',
        'is_all_day' => true,
        'deadline' => '2026-09-23 00:00:00',
    ]);

    $presenter = new TaskPresenter($task);

    expect($presenter->visualStatus())->toBe('due_soon');

    Carbon::setTestNow('2026-09-24 00:00:30');

    expect($presenter->visualStatus())->toBe('overdue');
});
