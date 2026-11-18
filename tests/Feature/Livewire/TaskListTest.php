<?php

use App\Livewire\TaskList;
use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Livewire\Livewire;

uses(RefreshDatabase::class);

it('advances from the restored sort on the first interaction', function () {
    $user = User::factory()->create();
    $this->actingAs($user);

    Livewire::test(TaskList::class, ['sort' => 'deadline'])
        ->assertSee('type="button"', false)
        ->assertSee('aria-label="Sort by deadline, currently ascending"', false)
        ->call('nextSort')
        ->assertSet('sort', '-deadline')
        ->assertSee('aria-label="Sort by deadline, currently descending"', false);
});

it('renders accessible names for task actions', function () {
    $user = User::factory()->create();
    $this->actingAs($user);

    Task::factory()->for($user)->create(['is_completed' => false]);
    Task::factory()->for($user)->create(['is_completed' => true]);

    Livewire::test(TaskList::class)
        ->assertSee('aria-label="Mark task as complete"', false)
        ->assertSee('aria-label="Mark task as incomplete"', false)
        ->assertSee('aria-label="Edit task"', false)
        ->assertSee('aria-label="Delete task"', false);
});

it('shows the Undo toast right after completing a task (§4.5)', function () {
    $user = User::factory()->create();
    $this->actingAs($user);

    $task = Task::factory()->for($user)->create(['is_completed' => false]);

    Livewire::test(TaskList::class)
        ->call('toggleComplete', $task->id)
        ->assertSet('showUndoToast', true)
        ->assertSet('undoState.taskId', $task->id)
        ->assertSet('undoState.title', $task->title)
        ->assertSet('undoState.status', 'todo')
        ->assertSet('undoState.completedAt', null)
        ->assertSee('was completed.')
        ->assertSee('Undo');
});

it('does not show the Undo toast when a completion is reverted', function () {
    $user = User::factory()->create();
    $this->actingAs($user);

    $task = Task::factory()->for($user)->create([
        'status' => 'done',
        'completed_at' => now(),
    ]);

    Livewire::test(TaskList::class)
        ->call('toggleComplete', $task->id)
        ->assertSet('showUndoToast', false)
        ->assertSet('undoState', null)
        ->assertDontSee('was completed.');
});

it('restores the previous completion state on Undo', function () {
    $user = User::factory()->create();
    $this->actingAs($user);

    $completedAt = now()->subHour();
    $task = Task::factory()->for($user)->create([
        'status' => 'in_progress',
        'completed_at' => null,
    ]);

    $component = Livewire::test(TaskList::class)
        ->call('toggleComplete', $task->id);

    expect($task->refresh()->is_completed)->toBeTrue()
        ->and($task->completed_at)->not->toBeNull();

    $component->call('undoComplete')
        ->assertSet('showUndoToast', false)
        ->assertSet('undoState', null);

    // The Undo restores the exact previous state (§4.5): the original status
    // and a cleared completion time, not a fresh un-complete.
    expect($task->refresh()->status->value)->toBe('in_progress')
        ->and($task->completed_at)->toBeNull();
});
