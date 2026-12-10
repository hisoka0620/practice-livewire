<?php

use App\Livewire\Dashboard;
use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Livewire\Livewire;

uses(RefreshDatabase::class);

it('counts the dashboard summaries with the §6.5 definitions', function () {
    $this->travelTo(Carbon::parse('2026-03-10 10:00:00'));

    $user = User::factory()->create();
    $this->actingAs($user);

    $create = fn (array $attributes) => Task::factory()->for($user)->create($attributes);

    $create(['title' => 'Overdue todo', 'status' => 'todo', 'deadline' => Carbon::parse('2026-03-09 18:00:00')]);
    $create(['title' => 'Overdue timed', 'status' => 'in_progress', 'deadline' => Carbon::parse('2026-03-10 09:00:00')]);
    $create(['title' => 'Due later today', 'status' => 'todo', 'deadline' => Carbon::parse('2026-03-10 18:00:00')]);
    $create([
        'title' => 'All-day today',
        'status' => 'in_progress',
        'is_all_day' => true,
        'deadline' => Carbon::parse('2026-03-10 00:00:00'),
    ]);
    $create(['title' => 'Tomorrow', 'status' => 'todo', 'deadline' => Carbon::parse('2026-03-11 09:00:00')]);
    $create(['title' => 'Next week', 'status' => 'todo', 'deadline' => Carbon::parse('2026-03-18 09:00:00')]);
    $create(['title' => 'No deadline', 'status' => 'todo', 'deadline' => null]);
    $create([
        'title' => 'Done this week',
        'status' => 'done',
        'completed_at' => Carbon::parse('2026-03-09 12:00:00'),
        'deadline' => Carbon::parse('2026-03-09 09:00:00'),
    ]);
    $create([
        'title' => 'Done last month',
        'status' => 'done',
        'completed_at' => Carbon::parse('2026-02-09 12:00:00'),
    ]);

    Livewire::test(Dashboard::class)
        ->assertViewHas('summary', fn (array $summary) => $summary === [
            'overdue' => 2,
            'dueToday' => 2,
            'incomplete' => 7,
            'completedWeek' => 1,
        ]);
});

it('orders and limits the dashboard lists', function () {
    $this->travelTo(Carbon::parse('2026-03-10 10:00:00'));

    $user = User::factory()->create();
    $this->actingAs($user);

    $create = fn (string $title, string $deadline, string $status = 'todo') => Task::factory()
        ->for($user)
        ->create([
            'title' => $title,
            'status' => $status,
            'deadline' => Carbon::parse($deadline),
        ]);

    $create('Older overdue', '2026-03-08 09:00:00');
    $create('Oldest overdue', '2026-03-07 09:00:00');
    $create('Soon overdue', '2026-03-09 09:00:00');
    $create('Due today later', '2026-03-10 18:00:00');
    $create('Due today earlier', '2026-03-10 12:00:00');
    $create('Next tomorrow', '2026-03-11 09:00:00');
    $create('Next day seven', '2026-03-17 23:00:00');
    $create('Day eight', '2026-03-18 09:00:00');

    Livewire::test(Dashboard::class)
        ->assertViewHas('lists', function (array $lists) {
            expect($lists['overdue']->pluck('title')->all())
                ->toBe(['Oldest overdue', 'Older overdue', 'Soon overdue'])
                ->and($lists['dueToday']->pluck('title')->all())
                ->toBe(['Due today earlier', 'Due today later'])
                ->and($lists['next7']->pluck('title')->all())
                ->toBe(['Next tomorrow', 'Next day seven']);

            return true;
        });
});

it('counts incomplete tasks per priority', function () {
    $user = User::factory()->create();
    $this->actingAs($user);

    Task::factory()->for($user)->create(['status' => 'todo', 'priority' => 'high']);
    Task::factory()->for($user)->create(['status' => 'todo', 'priority' => 'high']);
    Task::factory()->for($user)->create(['status' => 'in_progress', 'priority' => 'medium']);
    Task::factory()->for($user)->create(['status' => 'done', 'priority' => 'low', 'completed_at' => now()]);

    Livewire::test(Dashboard::class)
        ->assertViewHas('priorityCounts', [
            'high' => 2,
            'medium' => 1,
            'low' => 0,
        ]);
});

it('refreshes after a task is saved or deleted', function () {
    $user = User::factory()->create();
    $this->actingAs($user);

    $component = Livewire::test(Dashboard::class)
        ->assertViewHas('summary', fn (array $summary) => $summary['incomplete'] === 0);

    Task::factory()->for($user)->create(['status' => 'todo']);

    $component->dispatch('task-saved')
        ->assertViewHas('summary', fn (array $summary) => $summary['incomplete'] === 1);

    Task::query()->delete();

    $component->dispatch('task-deleted')
        ->assertViewHas('summary', fn (array $summary) => $summary['incomplete'] === 0);
});

it('renders the dashboard at its route with the summary cards and links', function () {
    $user = User::factory()->create();
    $this->actingAs($user);

    $this->get(route('dashboard'))
        ->assertOk()
        ->assertSeeLivewire(Dashboard::class)
        ->assertSee('Overdue')
        ->assertSee('Due today')
        ->assertSee('Incomplete')
        ->assertSee('Completed this week')
        ->assertSee('Next 7 days')
        ->assertSee(route('tasks', ['status' => 'overdue']), false)
        ->assertSee(route('tasks', ['due' => 'today']), false)
        ->assertSee(route('tasks', ['status' => 'incomplete']), false)
        ->assertSee('completed=week')
        ->assertSee(route('tasks', ['due' => 'next7']), false);
});
