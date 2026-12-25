<?php

use App\Application\Tasks\TaskFilters;
use App\Application\Tasks\TaskQuery;
use App\Enums\TaskPriority;
use App\Enums\TaskStatusFilter;
use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;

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

it('applies the due today condition to all-day and timed tasks', function () {
    $this->travelTo(Carbon::parse('2026-03-10 10:00:00'));

    $user = User::factory()->create();

    Task::factory()->for($user)->create([
        'title' => 'All-day today',
        'status' => 'todo',
        'is_all_day' => true,
        'deadline' => Carbon::parse('2026-03-10 00:00:00'),
    ]);
    Task::factory()->for($user)->create([
        'title' => 'Earlier today',
        'status' => 'todo',
        'is_all_day' => false,
        'deadline' => Carbon::parse('2026-03-10 09:00:00'),
    ]);
    Task::factory()->for($user)->create([
        'title' => 'Later today',
        'status' => 'in_progress',
        'is_all_day' => false,
        'deadline' => Carbon::parse('2026-03-10 11:00:00'),
    ]);
    Task::factory()->for($user)->create([
        'title' => 'Tomorrow',
        'status' => 'todo',
        'deadline' => Carbon::parse('2026-03-11 09:00:00'),
    ]);

    $tasks = app(TaskQuery::class)
        ->forUser($user, TaskFilters::fromLivewire(
            search: '',
            priority: '',
            taskStatus: '',
            due: 'today',
        ))
        ->get();

    expect($tasks->pluck('title')->sort()->values()->all())
        ->toBe(['All-day today', 'Later today']);
});

it('applies the next 7 days condition from tomorrow through day seven', function () {
    $this->travelTo(Carbon::parse('2026-03-10 10:00:00'));

    $user = User::factory()->create();

    $create = fn (string $title, string $deadline) => Task::factory()
        ->for($user)
        ->create([
            'title' => $title,
            'status' => 'todo',
            'deadline' => Carbon::parse($deadline),
        ]);

    $create('Today', '2026-03-10 18:00:00');
    $create('Tomorrow', '2026-03-11 09:00:00');
    $create('Day seven', '2026-03-17 23:00:00');
    $create('Day eight', '2026-03-18 09:00:00');

    $tasks = app(TaskQuery::class)
        ->forUser($user, TaskFilters::fromLivewire(
            search: '',
            priority: '',
            taskStatus: '',
            due: 'next7',
        ))
        ->get();

    expect($tasks->pluck('title')->sort()->values()->all())
        ->toBe(['Day seven', 'Tomorrow']);
});

it('applies the completed this week condition from Sunday', function () {
    $this->travelTo(Carbon::parse('2026-03-11 10:00:00'));

    $user = User::factory()->create();

    $create = fn (string $title, string $completedAt) => Task::factory()
        ->for($user)
        ->create([
            'title' => $title,
            'status' => 'done',
            'completed_at' => Carbon::parse($completedAt),
        ]);

    $create('Sunday', '2026-03-08 00:00:00');
    $create('Saturday', '2026-03-07 23:59:59');

    $tasks = app(TaskQuery::class)
        ->forUser($user, TaskFilters::fromLivewire(
            search: '',
            priority: '',
            taskStatus: '',
            completed: 'week',
        ))
        ->get();

    expect($tasks->pluck('title')->all())->toBe(['Sunday']);
});

it('matches the incomplete summary with the incomplete filter', function () {
    $this->travelTo(Carbon::parse('2026-03-10 10:00:00'));

    $user = User::factory()->create();

    Task::factory()->for($user)->create([
        'status' => 'todo',
        'is_completed' => false,
        'deadline' => Carbon::parse('2026-03-09 10:00:00'),
    ]);
    Task::factory()->for($user)->create([
        'status' => 'in_progress',
        'is_completed' => false,
        'deadline' => null,
    ]);
    Task::factory()->for($user)->create([
        'status' => 'done',
        'is_completed' => true,
        'completed_at' => Carbon::parse('2026-03-10 09:00:00'),
    ]);

    $query = app(TaskQuery::class);
    $filters = new TaskFilters(status: TaskStatusFilter::Incomplete);

    expect($query->forUser($user, $filters)->count())->toBe(2)
        ->and($query->summary($user)['incomplete'])->toBe(2);
});
