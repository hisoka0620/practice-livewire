<?php

use App\Application\Tasks\TaskActions;
use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;

uses(RefreshDatabase::class);

it('toggles completion for the task owner', function () {
    $user = User::factory()->create();
    $task = Task::factory()->for($user)->create([
        'is_completed' => false,
    ]);

    app(TaskActions::class)->toggleCompletion($user, $task->id);

    expect($task->refresh()->is_completed)->toBeTrue();
});

it('cannot modify another users task', function () {
    $user = User::factory()->create();
    $otherUser = User::factory()->create();

    $task = Task::factory()->for($otherUser)->create();

    app(TaskActions::class)->toggleCompletion($user, $task->id);
})->throws(\Illuminate\Database\Eloquent\ModelNotFoundException::class);

it('updates a task deadline', function () {
    $user = User::factory()->create();
    $task = Task::factory()->for($user)->create();

    $deadline = Carbon::parse('2026-09-20 10:00:00');

    app(TaskActions::class)->updateDeadline(
        $user,
        $task->id,
        $deadline,
    );

    expect($task->refresh()->deadline->equalTo($deadline))->toBeTrue();
});

it('resets deadline_notified_at when the deadline changes', function () {
    $user = User::factory()->create();

    $task = Task::factory()->for($user)->create([
        'deadline' => Carbon::parse('2026-09-20 10:00:00'),
    ]);
    $task->forceFill(['deadline_notified_at' => Carbon::parse('2026-09-19 10:00:00')])->save();

    app(TaskActions::class)->updateDeadline(
        $user,
        $task->id,
        Carbon::parse('2026-10-25 18:00:00'),
    );

    expect($task->refresh()->deadline_notified_at)->toBeNull();
});

it('keeps deadline_notified_at when the deadline is unchanged', function () {
    $user = User::factory()->create();
    $notifiedAt = Carbon::parse('2026-09-19 10:00:00');

    $task = Task::factory()->for($user)->create([
        'deadline' => Carbon::parse('2026-09-20 10:00:00'),
    ]);
    $task->forceFill(['deadline_notified_at' => $notifiedAt])->save();

    app(TaskActions::class)->updateDeadline(
        $user,
        $task->id,
        $task->deadline,
    );

    expect($task->refresh()->deadline_notified_at)->toBe('2026-09-19 10:00:00');
});

it('creates a task for the user', function () {
    $user = User::factory()->create();

    $task = app(TaskActions::class)->create($user, [
        'title' => 'Seeded task',
        'priority' => 'high',
        'deadline' => '2026-10-01T08:30:00-07:00',
    ]);

    expect($task->title)->toBe('Seeded task');
    expect($task->priority)->toBe('high');
    // Deadlines persist in the application timezone (Asia/Tokyo):
    // Oct 1 08:30 -07:00 is Oct 2 00:30 in Tokyo.
    expect($task->deadline->format('Y-m-d H:i:s'))->toBe('2026-10-02 00:30:00');
    expect($task->user_id)->toBe($user->id);
});

it('creates a task with defaults and no deadline', function () {
    $user = User::factory()->create();

    $task = app(TaskActions::class)->create($user, ['title' => 'Bare task']);

    expect($task->priority)->toBe('medium');
    expect($task->deadline)->toBeNull();
});
