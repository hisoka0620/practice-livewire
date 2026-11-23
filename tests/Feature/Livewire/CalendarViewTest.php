<?php

use App\Livewire\CalendarView;
use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Livewire\Livewire;

uses(RefreshDatabase::class);

afterEach(function () {
    Carbon::setTestNow();
});

it('loads the authenticated users tasks from a UTC calendar range', function () {
    Carbon::setTestNow(Carbon::parse('2026-09-22 12:00:00', config('app.timezone')));

    $user = User::factory()->create();
    $otherUser = User::factory()->create();
    $deadline = Carbon::parse('2026-09-23 00:30:00', config('app.timezone'));

    $task = Task::factory()->for($user)->create([
        'deadline' => $deadline,
        'is_completed' => false,
    ]);
    Task::factory()->for($otherUser)->create([
        'deadline' => $deadline,
        'is_completed' => false,
    ]);

    $this->actingAs($user);

    $component = Livewire::test(CalendarView::class)
        ->call('loadEvents', '2026-09-22T15:00:00.000Z', '2026-09-23T15:00:00.000Z');

    $events = $component->get('calendarEvents');

    expect($events)->toHaveCount(1)
        ->and($events[0]['id'])->toBe((string) $task->id)
        ->and($events[0]['start'])->toBe('2026-09-22T15:30:00.000000Z')
        ->and($events[0]['extendedProps']['deadline'])->toBe($events[0]['start']);
});

it('rejects invalid calendar ranges without changing state or dispatching events', function (mixed $start, mixed $end, string $errorField) {
    $user = User::factory()->create();
    $this->actingAs($user);
    DB::enableQueryLog();
    DB::flushQueryLog();

    Livewire::test(CalendarView::class)
        ->set('rangeStart', 'previous-start')
        ->set('rangeEnd', 'previous-end')
        ->set('calendarEvents', [['id' => 'previous-event']])
        ->call('loadEvents', $start, $end)
        ->assertHasErrors($errorField)
        ->assertSet('rangeStart', 'previous-start')
        ->assertSet('rangeEnd', 'previous-end')
        ->assertSet('calendarEvents', [['id' => 'previous-event']])
        ->assertNotDispatched('calendarEventsUpdated');

    $taskQueries = collect(DB::getQueryLog())
        ->filter(fn (array $query) => str_contains(strtolower($query['query']), 'tasks'));
    DB::disableQueryLog();

    expect($taskQueries)->toBeEmpty();
})->with([
    'malformed start' => ['2026-09-22T15:00:00Z', '2026-09-23T15:00:00.000Z', 'start'],
    'impossible start' => ['2026-02-30T15:00:00.000Z', '2026-09-23T15:00:00.000Z', 'start'],
    'array start' => [['2026-09-22T15:00:00.000Z'], '2026-09-23T15:00:00.000Z', 'start'],
    'numeric start' => [123, '2026-09-23T15:00:00.000Z', 'start'],
    'empty start' => ['', '2026-09-23T15:00:00.000Z', 'start'],
    'malformed end' => ['2026-09-22T15:00:00.000Z', '2026-09-23T15:00:00Z', 'end'],
    'impossible end' => ['2026-09-22T15:00:00.000Z', '2026-02-30T15:00:00.000Z', 'end'],
    'array end' => ['2026-09-22T15:00:00.000Z', ['2026-09-23T15:00:00.000Z'], 'end'],
    'numeric end' => ['2026-09-22T15:00:00.000Z', 123, 'end'],
    'empty end' => ['2026-09-22T15:00:00.000Z', '', 'end'],
]);

it('accepts a 42-day calendar range', function () {
    $user = User::factory()->create();
    $task = Task::factory()->for($user)->create([
        'deadline' => Carbon::parse('2026-09-20 12:00:00', config('app.timezone')),
        'is_completed' => false,
    ]);
    $this->actingAs($user);

    Livewire::test(CalendarView::class)
        ->call('loadEvents', '2026-09-01T00:00:00.000Z', '2026-10-13T00:00:00.000Z')
        ->assertHasNoErrors()
        ->assertSet('rangeStart', '2026-09-01T00:00:00.000Z')
        ->assertSet('rangeEnd', '2026-10-13T00:00:00.000Z')
        ->assertSet('calendarEvents', fn (array $events) => count($events) === 1 && $events[0]['id'] === (string) $task->id)
        ->assertDispatched('calendarEventsUpdated');
});

it('accepts a 42-local-day calendar range across DST end', function () {
    $user = User::factory()->create();
    $this->actingAs($user);

    // [Sep 27 00:00 EDT, Nov 8 00:00 EST) is 42 local days plus one elapsed hour.
    Livewire::test(CalendarView::class)
        ->call('loadEvents', '2026-09-27T04:00:00.000Z', '2026-11-08T05:00:00.000Z')
        ->assertHasNoErrors()
        ->assertSet('rangeStart', '2026-09-27T04:00:00.000Z')
        ->assertSet('rangeEnd', '2026-11-08T05:00:00.000Z')
        ->assertDispatched('calendarEventsUpdated');
});

it('accepts a range at the maximum allowed elapsed duration', function () {
    $user = User::factory()->create();
    $this->actingAs($user);

    Livewire::test(CalendarView::class)
        ->call('loadEvents', '2026-09-01T00:00:00.000Z', '2026-10-15T00:00:00.000Z')
        ->assertHasNoErrors()
        ->assertSet('rangeStart', '2026-09-01T00:00:00.000Z')
        ->assertSet('rangeEnd', '2026-10-15T00:00:00.000Z')
        ->assertDispatched('calendarEventsUpdated');
});

it('rejects ranges over the maximum allowed elapsed duration or with invalid ordering', function (string $start, string $end, string $errorField) {
    $user = User::factory()->create();
    $this->actingAs($user);
    DB::enableQueryLog();
    DB::flushQueryLog();

    Livewire::test(CalendarView::class)
        ->set('rangeStart', 'previous-start')
        ->set('rangeEnd', 'previous-end')
        ->set('calendarEvents', [['id' => 'previous-event']])
        ->call('loadEvents', $start, $end)
        ->assertHasErrors($errorField)
        ->assertSet('rangeStart', 'previous-start')
        ->assertSet('rangeEnd', 'previous-end')
        ->assertSet('calendarEvents', [['id' => 'previous-event']])
        ->assertNotDispatched('calendarEventsUpdated');

    $taskQueries = collect(DB::getQueryLog())
        ->filter(fn (array $query) => str_contains(strtolower($query['query']), 'tasks'));
    DB::disableQueryLog();

    expect($taskQueries)->toBeEmpty();
})->with([
    'one millisecond over maximum elapsed duration' => ['2026-09-01T00:00:00.000Z', '2026-10-15T00:00:00.001Z', 'end'],
    'reversed range' => ['2026-10-13T00:00:00.000Z', '2026-09-01T00:00:00.000Z', 'start'],
    'empty range' => ['2026-09-01T00:00:00.000Z', '2026-09-01T00:00:00.000Z', 'start'],
]);

it('rejects invalid task deadlines without changing the task or dispatching events', function (mixed $newDeadline) {
    $user = User::factory()->create();
    $originalDeadline = Carbon::parse('2026-09-23 18:30:00', config('app.timezone'));
    $task = Task::factory()->for($user)->create([
        'deadline' => $originalDeadline,
        'is_completed' => false,
    ]);
    $this->actingAs($user);

    Livewire::test(CalendarView::class)
        ->call('updateTaskDeadline', $task->id, $newDeadline)
        ->assertHasErrors('newDeadline')
        ->assertNotDispatched('calendarEventsUpdated');

    expect($task->refresh()->deadline->equalTo($originalDeadline))->toBeTrue();
})->with([
    'array deadline' => [['2026-09-24T15:45:00.000Z']],
    'numeric deadline' => [123],
    'empty deadline' => [''],
    'malformed deadline' => '2026-09-24T15:45:00Z',
    'impossible deadline' => '2026-02-30T15:45:00.000Z',
    'date-only deadline for a timed task' => ['2026-09-24'],
]);

it('saves a UTC calendar deadline without changing its instant', function () {
    Carbon::setTestNow(Carbon::parse('2026-09-22 12:00:00', config('app.timezone')));

    $user = User::factory()->create();
    $task = Task::factory()->for($user)->create([
        'deadline' => Carbon::parse('2026-09-23 18:30:00', config('app.timezone')),
        'is_completed' => false,
    ]);
    $this->actingAs($user);

    $component = Livewire::test(CalendarView::class)
        ->call('loadEvents', '2026-09-22T15:00:00.000Z', '2026-09-23T15:00:00.000Z')
        ->assertSet('rangeStart', '2026-09-22T15:00:00.000Z')
        ->assertSet('rangeEnd', '2026-09-23T15:00:00.000Z');

    $component->call('updateTaskDeadline', $task->id, '2026-09-24T15:45:00.000Z');

    $savedDeadline = $task->refresh()->deadline;
    $inputInstant = Carbon::parse('2026-09-24T15:45:00.000Z');

    expect($savedDeadline->equalTo($inputInstant))->toBeTrue();
});

it('saves an all-day drag as that day\'s midnight', function () {
    $user = User::factory()->create();
    $task = Task::factory()->for($user)->create([
        'deadline' => Carbon::parse('2026-09-23 00:00:00', config('app.timezone')),
        'is_all_day' => true,
        'is_completed' => false,
    ]);
    $this->actingAs($user);

    Livewire::test(CalendarView::class)
        ->call('updateTaskDeadline', $task->id, '2026-09-27', true)
        ->assertReturned(true);

    $task->refresh();

    expect($task->is_all_day)->toBeTrue()
        ->and($task->deadline->format('Y-m-d H:i:s'))->toBe('2026-09-27 00:00:00');
});

it('does not reload events for filters or task changes before a calendar range is set', function () {
    $user = User::factory()->create();
    $task = Task::factory()->for($user)->create([
        'deadline' => Carbon::parse('2026-09-23 18:30:00', config('app.timezone')),
        'is_completed' => false,
    ]);
    $this->actingAs($user);

    $component = Livewire::test(CalendarView::class)
        ->set('filters.priority', 'high')
        ->assertNotDispatched('calendarEventsUpdated')
        ->call('clearFilters')
        ->assertNotDispatched('calendarEventsUpdated')
        ->dispatch('task-saved')
        ->assertNotDispatched('calendarEventsUpdated')
        ->call('updateTaskDeadline', $task->id, '2026-09-24T15:45:00.000Z')
        ->assertReturned(true)
        ->assertNotDispatched('calendarEventsUpdated');

    expect($task->refresh()->deadline->equalTo(Carbon::parse('2026-09-24T15:45:00.000Z')))->toBeTrue();

    $component->call('toggleTaskCompletion', $task->id)
        ->assertReturned(true)
        ->assertNotDispatched('calendarEventsUpdated');

    expect($task->refresh()->is_completed)->toBeTrue();

    $component->call('deleteTask', $task->id)
        ->assertReturned(true)
        ->assertNotDispatched('calendarEventsUpdated');

    expect(Task::find($task->id))->toBeNull();
});

it('refreshes the current range after filters and task changes', function () {
    Carbon::setTestNow(Carbon::parse('2026-09-22 12:00:00', config('app.timezone')));

    $user = User::factory()->create();
    $lowTask = Task::factory()->for($user)->create([
        'title' => 'Low priority task',
        'priority' => 'low',
        'deadline' => Carbon::parse('2026-09-23 18:30:00', config('app.timezone')),
        'is_completed' => false,
    ]);
    $highTask = Task::factory()->for($user)->create([
        'title' => 'High priority task',
        'priority' => 'high',
        'deadline' => Carbon::parse('2026-09-24 18:30:00', config('app.timezone')),
        'is_completed' => false,
    ]);
    $this->actingAs($user);

    $component = Livewire::test(CalendarView::class)
        ->call('loadEvents', '2026-09-22T15:00:00.000Z', '2026-09-25T15:00:00.000Z')
        ->assertSet('calendarEvents', fn (array $events) => count($events) === 2)
        ->set('filters.priority', 'high')
        ->assertSet('calendarEvents', fn (array $events) => count($events) === 1 && $events[0]['id'] === (string) $highTask->id)
        ->call('clearFilters')
        ->assertSet('calendarEvents', fn (array $events) => count($events) === 2);

    $savedTask = Task::factory()->for($user)->create([
        'priority' => 'medium',
        'deadline' => Carbon::parse('2026-09-24 20:30:00', config('app.timezone')),
    ]);

    $component->dispatch('task-saved')
        ->assertSet('calendarEvents', fn (array $events) => count($events) === 3)
        ->call('updateTaskDeadline', $lowTask->id, '2026-09-26T15:45:00.000Z')
        ->assertReturned(true)
        ->assertSet('calendarEvents', fn (array $events) => count($events) === 2)
        ->call('toggleTaskCompletion', $highTask->id)
        ->assertReturned(true)
        ->assertSet('calendarEvents', fn (array $events) => count($events) === 2 && collect($events)->firstWhere('id', (string) $highTask->id)['extendedProps']['completed'] === true)
        ->call('deleteTask', $highTask->id)
        ->assertReturned(true)
        ->assertSet('calendarEvents', fn (array $events) => count($events) === 1 && $events[0]['id'] === (string) $savedTask->id);
});

it('syncs the calendar filters with the URL parameters', function () {
    $user = User::factory()->create();
    $this->actingAs($user);

    Livewire::withQueryParams([
        'priority' => 'high',
        'status' => 'overdue',
    ])
        ->test(\App\Livewire\Calendar::class)
        ->assertSet('filters', [
            'search' => '',
            'priority' => 'high',
            'taskStatus' => 'overdue',
        ])
        ->set('filters.priority', 'low')
        ->assertSet('priority', 'low')
        ->set('filters.taskStatus', 'done')
        ->assertSet('taskStatus', 'done');
});

it('ignores array calendar URL values', function () {
    $user = User::factory()->create();
    $this->actingAs($user);

    Livewire::withQueryParams([
        'priority' => ['high'],
        'status' => ['overdue'],
    ])
        ->test(\App\Livewire\Calendar::class)
        ->assertSet('priority', '')
        ->assertSet('taskStatus', '')
        ->assertSet('filters', [
            'search' => '',
            'priority' => '',
            'taskStatus' => '',
        ]);
});
