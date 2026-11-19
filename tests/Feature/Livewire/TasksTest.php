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

    Livewire::withQueryParams(['sort' => 'deadline', 'direction' => 'asc'])
        ->test(Tasks::class)
        ->assertSet('sort', 'deadline')
        ->assertSet('direction', 'asc')
        ->assertSeeInOrder(['Earlier deadline', 'Later deadline']);
});

it('restores a descending deadline sort from the URL', function () {
    $user = User::factory()->create();
    Task::factory()->for($user)->create([
        'title' => 'Later deadline',
        'deadline' => now()->addDays(2),
    ]);
    Task::factory()->for($user)->create([
        'title' => 'Earlier deadline',
        'deadline' => now()->addDay(),
    ]);

    $this->actingAs($user);

    Livewire::withQueryParams(['sort' => 'deadline', 'direction' => 'desc'])
        ->test(Tasks::class)
        ->assertSeeInOrder(['Later deadline', 'Earlier deadline']);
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
            'sort' => '',
            'direction' => '',
            'due' => '',
            'completed' => '',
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
        ->assertSet('taskStatus', 'overdue')
        ->set('filters.sort', 'deadline')
        ->assertSet('sort', 'deadline')
        ->set('filters.direction', 'desc')
        ->assertSet('direction', 'desc');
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

it('applies the due today URL condition and removes it with a chip', function () {
    $user = User::factory()->create();
    $this->actingAs($user);

    Task::factory()->for($user)->create([
        'title' => 'Today task',
        'status' => 'todo',
        'deadline' => now()->addHour(),
    ]);
    Task::factory()->for($user)->create([
        'title' => 'Tomorrow task',
        'status' => 'todo',
        'deadline' => now()->addDay(),
    ]);

    Livewire::withQueryParams(['due' => 'today'])
        ->test(Tasks::class)
        ->assertSet('filters.due', 'today')
        ->assertSee('Today task')
        ->assertDontSee('Tomorrow task')
        ->assertSee('Due today')
        ->call('removeDueFilter')
        ->assertSet('due', '')
        ->assertDontSee('Due today');
});

it('applies the completed this week URL condition', function () {
    $user = User::factory()->create();
    $this->actingAs($user);

    Task::factory()->for($user)->create([
        'title' => 'Recent completion',
        'status' => 'done',
        'completed_at' => now()->subHour(),
    ]);
    Task::factory()->for($user)->create([
        'title' => 'Old completion',
        'status' => 'done',
        'completed_at' => now()->subDays(8),
    ]);

    Livewire::withQueryParams(['status' => 'done', 'completed' => 'week'])
        ->test(Tasks::class)
        ->assertSet('filters.completed', 'week')
        ->assertSee('Recent completion')
        ->assertDontSee('Old completion')
        ->assertSee('Completed this week')
        ->call('removeCompletedFilter')
        ->assertSet('completed', '')
        ->assertDontSee('Completed this week');
});
