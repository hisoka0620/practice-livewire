<?php

use App\Livewire\Tasks;
use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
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
        'q' => 'report',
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

it('replaces invalid URL values with their defaults', function () {
    $user = User::factory()->create();
    $this->actingAs($user);

    Livewire::withQueryParams([
        'status' => 'abc',
        'priority' => 'urgent',
        'due' => 'tomorrow',
        'completed' => 'month',
        'sort' => 'xyz',
        'direction' => 'up',
    ])
        ->test(Tasks::class)
        ->assertSet('taskStatus', '')
        ->assertSet('priority', '')
        ->assertSet('due', '')
        ->assertSet('completed', '')
        ->assertSet('sort', '')
        ->assertSet('direction', '');
});

it('normalizes URL-bound filters after mount', function () {
    $user = User::factory()->create();
    $this->actingAs($user);

    Livewire::test(Tasks::class)
        ->set('priority', 'urgent')
        ->assertSet('priority', '')
        ->assertSet('filters.priority', '')
        ->set('taskStatus', 'abc')
        ->assertSet('taskStatus', '')
        ->assertSet('filters.taskStatus', '')
        ->set('due', 'tomorrow')
        ->assertSet('due', '')
        ->assertSet('filters.due', '');
});

it('omits the default sort from the URL state', function () {
    $user = User::factory()->create();
    $this->actingAs($user);

    Livewire::withQueryParams(['sort' => 'created', 'direction' => 'desc'])
        ->test(Tasks::class)
        ->assertSet('sort', '')
        ->assertSet('direction', '');
});

it('treats a sort without a direction as ascending', function () {
    $user = User::factory()->create();
    Task::factory()->for($user)->create([
        'title' => 'Newer task',
        'created_at' => now()->subDay(),
    ]);
    Task::factory()->for($user)->create([
        'title' => 'Older task',
        'created_at' => now()->subDays(2),
    ]);
    $this->actingAs($user);

    Livewire::withQueryParams(['sort' => 'created'])
        ->test(Tasks::class)
        ->assertSet('sort', 'created')
        ->assertSet('direction', '')
        ->assertSeeInOrder(['Older task', 'Newer task']);
});

it('ignores a direction without a sort', function () {
    $user = User::factory()->create();
    $this->actingAs($user);

    Livewire::withQueryParams(['direction' => 'desc'])
        ->test(Tasks::class)
        ->assertSet('sort', '')
        ->assertSet('direction', '');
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
    // Pin the clock so an addHour() deadline cannot cross midnight and
    // silently become tomorrow's task when CI runs near 00:00 JST.
    $this->travelTo(Carbon::parse('2026-12-08 12:00:00', config('app.timezone')));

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
    // Pin the clock so subHour() cannot fall into the previous week when
    // CI runs just after the Sunday week boundary.
    $this->travelTo(Carbon::parse('2026-12-08 12:00:00', config('app.timezone')));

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

it('ignores array values in the URL', function () {
    $user = User::factory()->create();
    $this->actingAs($user);

    Livewire::withQueryParams([
        'q' => ['report'],
        'status' => ['overdue'],
        'priority' => ['high'],
        'due' => ['today'],
        'completed' => ['week'],
        'sort' => ['deadline'],
        'direction' => ['asc'],
    ])
        ->test(Tasks::class)
        ->assertSet('search', '')
        ->assertSet('priority', '')
        ->assertSet('taskStatus', '')
        ->assertSet('due', '')
        ->assertSet('completed', '')
        ->assertSet('sort', '')
        ->assertSet('direction', '');
});
