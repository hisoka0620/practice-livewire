<?php

use App\Application\Tasks\TaskFilters;
use App\Application\Tasks\TaskQuery;
use App\Enums\TaskPriority;
use App\Enums\TaskStatusFilter;
use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

it('returns only the authenticated user tasks', function () {
    $user = User::factory()->create();
    $otherUser = User::factory()->create();

    Task::factory()->for($user)->create(['title' => 'visible task']);
    Task::factory()->for($otherUser)->create(['title' => 'hidden task']);

    $tasks = app(TaskQuery::class)
        ->forUser($user, new TaskFilters)
        ->get();

    expect($tasks)->toHaveCount(1)
        ->and($tasks->first()->title)->toBe('visible task');
});

it('filters tasks by priority', function () {
    $user = User::factory()->create();

    Task::factory()->for($user)->create(['priority' => 'high']);
    Task::factory()->for($user)->create(['priority' => 'low']);

    $filters = new TaskFilters(
        priority: TaskPriority::High,
    );

    $tasks = app(TaskQuery::class)
        ->forUser($user, $filters)
        ->get();

    expect($tasks)->toHaveCount(1)
        ->and($tasks->first()->priority)->toBe('high');
});

it('searches only the title and description, not the priority', function () {
    $user = User::factory()->create();

    Task::factory()->for($user)->create([
        'title' => 'Monthly report',
        'description' => null,
        'priority' => 'high',
    ]);

    $filters = new TaskFilters(search: 'high');

    $tasks = app(TaskQuery::class)
        ->forUser($user, $filters)
        ->get();

    expect($tasks)->toHaveCount(0);
});

it('applies every status filter without excluding overlapping definitions', function (string $status, array $expectedTitles) {
    $user = User::factory()->create();

    Task::factory()->for($user)->create([
        'title' => 'Overdue todo',
        'status' => 'todo',
        'deadline' => now()->subDay(),
    ]);
    Task::factory()->for($user)->create([
        'title' => 'Future in progress',
        'status' => 'in_progress',
        'deadline' => now()->addDay(),
    ]);
    Task::factory()->for($user)->create([
        'title' => 'No deadline todo',
        'status' => 'todo',
        'deadline' => null,
    ]);
    Task::factory()->for($user)->create([
        'title' => 'Done task',
        'status' => 'done',
        'completed_at' => now(),
        'deadline' => now()->addDay(),
    ]);

    $tasks = app(TaskQuery::class)
        ->forUser($user, new TaskFilters(
            status: TaskStatusFilter::from($status),
        ))
        ->get();

    expect($tasks->pluck('title')->sort()->values()->all())
        ->toBe(collect($expectedTitles)->sort()->values()->all());
})->with([
    'all' => ['', ['Overdue todo', 'Future in progress', 'No deadline todo', 'Done task']],
    'incomplete' => ['incomplete', ['Overdue todo', 'Future in progress', 'No deadline todo']],
    'overdue' => ['overdue', ['Overdue todo']],
    'to do' => ['todo', ['Overdue todo', 'No deadline todo']],
    'in progress' => ['in_progress', ['Future in progress']],
    'done' => ['done', ['Done task']],
]);
