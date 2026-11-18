<?php

use App\Livewire\Tasks;
use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Livewire\Livewire;

uses(RefreshDatabase::class);

it('restores the deadline sort from the URL', function () {
    $user = User::factory()->create();
    Task::factory()->for($user)->create([
        'title' => 'Later deadline',
        'deadline' => now()->addDays(2),
        'is_completed' => false,
    ]);
    Task::factory()->for($user)->create([
        'title' => 'Earlier deadline',
        'deadline' => now()->addDay(),
        'is_completed' => false,
    ]);

    $this->actingAs($user);

    Livewire::withQueryParams(['sort' => 'deadline'])
        ->test(Tasks::class)
        ->assertSet('sort', 'deadline')
        ->assertSeeInOrder(['Earlier deadline', 'Later deadline']);
});

it('restores the filters from the URL', function () {
    $user = User::factory()->create();
    $this->actingAs($user);

    Livewire::withQueryParams([
        'search' => 'report',
        'priority' => 'high',
        'status' => 'overdue',
    ])
        ->test(Tasks::class)
        ->assertSet('search', 'report')
        ->assertSet('priority', 'high')
        ->assertSet('taskStatus', 'overdue')
        ->assertSet('filters', [
            'search' => 'report',
            'priority' => 'high',
            'taskStatus' => 'overdue',
        ]);
});

it('syncs filter changes back to the URL parameters', function () {
    $user = User::factory()->create();
    $this->actingAs($user);

    Livewire::test(Tasks::class)
        ->set('filters.search', 'report')
        ->assertSet('search', 'report')
        ->set('filters.priority', 'high')
        ->assertSet('priority', 'high')
        ->set('filters.taskStatus', 'overdue')
        ->assertSet('taskStatus', 'overdue');
});

it('shows the overdue banner only while overdue tasks exist and the status filter is not overdue', function () {
    $user = User::factory()->create();
    Task::factory()->for($user)->create([
        'deadline' => now()->subDay(),
        'is_completed' => false,
    ]);
    $this->actingAs($user);

    $component = Livewire::test(Tasks::class)
        ->assertSet('overdueTasksCount', 1)
        ->assertSee('You have 1 overdue task.');

    $component->set('filters.taskStatus', 'overdue')
        ->assertDontSee('You have 1 overdue task.');

    Task::factory()->for($user)->create([
        'deadline' => now()->addDay(),
        'is_completed' => false,
    ]);

    $component->call('refresh')
        ->assertSet('overdueTasksCount', 1);
});

it('refreshes the overdue task count when the task list reports an update', function () {
    $user = User::factory()->create();
    Task::factory()->for($user)->create([
        'deadline' => now()->subDay(),
        'is_completed' => false,
    ]);
    $this->actingAs($user);

    $component = Livewire::test(Tasks::class)
        ->assertSet('overdueTasksCount', 1);

    Task::query()->update(['status' => 'done', 'completed_at' => now()]);

    $component->dispatch('task-list-updated')
        ->assertSet('overdueTasksCount', 0);
});
