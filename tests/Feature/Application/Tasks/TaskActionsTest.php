<?php

use App\Application\Tasks\TaskActions;
use App\Enums\TaskStatus;
use App\Models\Task;
use App\Models\User;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Validation\ValidationException;

uses(RefreshDatabase::class);

it('toggles completion for the task owner', function () {
    $user = User::factory()->create();
    $task = Task::factory()->for($user)->create([
        'is_completed' => false,
    ]);

    app(TaskActions::class)->toggleCompletion($user, $task->id);

    expect($task->refresh()->is_completed)->toBeTrue();
});

it('sets the completion time when completing and clears it when un-completing', function () {
    $user = User::factory()->create();
    $task = Task::factory()->for($user)->create([
        'is_completed' => false,
    ]);

    app(TaskActions::class)->toggleCompletion($user, $task->id);

    expect($task->refresh()->status)->toBe(TaskStatus::Done)
        ->and($task->completed_at)->not->toBeNull();

    app(TaskActions::class)->toggleCompletion($user, $task->id);

    expect($task->refresh()->status)->toBe(TaskStatus::Todo)
        ->and($task->completed_at)->toBeNull();
});

it('restores the previous completion state on undo', function () {
    $user = User::factory()->create();
    $task = Task::factory()->for($user)->create([
        'status' => TaskStatus::Done,
        'completed_at' => Carbon::now(),
    ]);

    app(TaskActions::class)->undoCompletion(
        $user,
        $task->id,
        TaskStatus::InProgress->value,
        null,
    );

    expect($task->refresh()->status)->toBe(TaskStatus::InProgress)
        ->and($task->completed_at)->toBeNull();
});

it('rejects an unknown previous status on undo', function () {
    $user = User::factory()->create();
    $task = Task::factory()->for($user)->create([
        'is_completed' => false,
    ]);

    app(TaskActions::class)->undoCompletion($user, $task->id, 'invalid', null);
})->throws(ValidationException::class);

it('rejects a future completion time on undo', function () {
    $user = User::factory()->create();
    $task = Task::factory()->for($user)->create([
        'is_completed' => false,
    ]);

    app(TaskActions::class)->undoCompletion(
        $user,
        $task->id,
        TaskStatus::Done->value,
        now()->addDay()->toIso8601String(),
    );
})->throws(ValidationException::class);

it('rejects a done status without a completion time on undo', function () {
    $user = User::factory()->create();
    $task = Task::factory()->for($user)->create([
        'is_completed' => false,
    ]);

    app(TaskActions::class)->undoCompletion(
        $user,
        $task->id,
        TaskStatus::Done->value,
        null,
    );
})->throws(ValidationException::class);

it('cannot modify another users task', function () {
    $user = User::factory()->create();
    $otherUser = User::factory()->create();

    $task = Task::factory()->for($otherUser)->create();

    app(TaskActions::class)->toggleCompletion($user, $task->id);
})->throws(ModelNotFoundException::class);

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
    $task->forceFill([
        'deadline_notified_at' => Carbon::parse('2026-09-19 10:00:00'),
        'reminder_claim_token' => 'claim-token',
    ])->save();

    app(TaskActions::class)->updateDeadline(
        $user,
        $task->id,
        Carbon::parse('2026-10-25 18:00:00'),
    );

    expect($task->refresh()->deadline_notified_at)->toBeNull()
        ->and($task->refresh()->reminder_claim_token)->toBeNull();
});

it('keeps deadline_notified_at when the deadline is unchanged', function () {
    $user = User::factory()->create();
    $notifiedAt = Carbon::parse('2026-09-19 10:00:00');

    $task = Task::factory()->for($user)->create([
        'deadline' => Carbon::parse('2026-09-20 10:00:00'),
    ]);
    $task->forceFill([
        'deadline_notified_at' => $notifiedAt,
        'reminder_claim_token' => 'claim-token',
    ])->save();

    app(TaskActions::class)->updateDeadline(
        $user,
        $task->id,
        $task->deadline,
    );

    expect($task->refresh()->deadline_notified_at)->toBe('2026-09-19 10:00:00')
        ->and($task->refresh()->reminder_claim_token)->toBe('claim-token');
});

it('resets the claim when only is_all_day changes', function () {
    $user = User::factory()->create();

    $task = Task::factory()->for($user)->create([
        'deadline' => Carbon::parse('2026-09-20 00:00:00'),
        'is_all_day' => false,
    ]);
    $task->forceFill([
        'deadline_notified_at' => Carbon::parse('2026-09-19 10:00:00'),
        'reminder_claim_token' => 'claim-token',
    ])->save();

    app(TaskActions::class)->updateDeadline($user, $task->id, $task->deadline, true);

    expect($task->refresh()->deadline_notified_at)->toBeNull()
        ->and($task->refresh()->reminder_claim_token)->toBeNull()
        ->and($task->refresh()->is_all_day)->toBeTrue();
});

it('keeps the claim when is_all_day is unchanged', function () {
    $user = User::factory()->create();
    $notifiedAt = Carbon::parse('2026-09-19 10:00:00');

    $task = Task::factory()->for($user)->create([
        'deadline' => Carbon::parse('2026-09-20 00:00:00'),
        'is_all_day' => true,
    ]);
    $task->forceFill([
        'deadline_notified_at' => $notifiedAt,
        'reminder_claim_token' => 'claim-token',
    ])->save();

    app(TaskActions::class)->updateDeadline($user, $task->id, $task->deadline, true);

    expect($task->refresh()->deadline_notified_at)->toBe('2026-09-19 10:00:00')
        ->and($task->refresh()->reminder_claim_token)->toBe('claim-token');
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

it('creates an all-day task with the deadline normalized to the day start', function () {
    $user = User::factory()->create();

    $task = app(TaskActions::class)->create($user, [
        'title' => 'All day task',
        'is_all_day' => true,
        'deadline' => '2026-10-01T08:30:00-07:00',
    ]);

    expect($task->is_all_day)->toBeTrue()
        // An all-day deadline is stored as the day's 00:00 in the app
        // timezone (requirements §3): the instant Oct 1 08:30 -07:00 is
        // Oct 2 in Tokyo.
        ->and($task->deadline->format('Y-m-d H:i:s'))->toBe('2026-10-02 00:00:00')
        ->and($task->status)->toBe(TaskStatus::Todo);
});

it('creates a task with defaults and no deadline', function () {
    $user = User::factory()->create();

    $task = app(TaskActions::class)->create($user, ['title' => 'Bare task']);

    expect($task->priority)->toBe('medium')
        ->and($task->status)->toBe(TaskStatus::Todo)
        ->and($task->deadline)->toBeNull()
        ->and($task->is_all_day)->toBeFalse();
});
