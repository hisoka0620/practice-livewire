<?php

use App\Models\Task;
use App\Presenters\TaskCalendarEventMapper;
use Illuminate\Support\Carbon;
use Tests\TestCase;

uses(TestCase::class);

afterEach(function () {
    Carbon::setTestNow();
});

it('maps a task to a FullCalendar event', function () {
    Carbon::setTestNow('2026-09-23 12:00:00');

    $task = new Task([
        'title' => 'Prepare report',
        'priority' => 'high',
        'is_completed' => false,
        'is_all_day' => false,
        'deadline' => Carbon::parse('2026-09-23 18:30:00', 'Asia/Tokyo'),
    ]);
    $task->id = 42;

    $event = (new TaskCalendarEventMapper)->map($task);

    expect($event['start'])->toEndWith('Z')
        ->and($event['extendedProps']['deadline'])->toEndWith('Z');

    $event['start'] = Carbon::parse($event['start'])->utc()->format('Y-m-d\TH:i:s.v\Z');
    $event['extendedProps']['deadline'] = Carbon::parse($event['extendedProps']['deadline'])
        ->utc()
        ->format('Y-m-d\TH:i:s.v\Z');

    expect($event)->toBe([
        'id' => '42',
        'title' => 'Prepare report',
        'start' => '2026-09-23T09:30:00.000Z',
        'allDay' => false,
        'end' => null,
        'color' => '#D97706',
        'extendedProps' => [
            'status' => 'due soon',
            'priority' => 'high',
            'deadline' => '2026-09-23T09:30:00.000Z',
            'isAllDay' => false,
            'isOverdue' => false,
            'completed' => false,
        ],
    ]);
});

it('maps Tokyo midnight deadlines to the previous UTC date consistently', function () {
    Carbon::setTestNow(Carbon::parse('2026-09-22 12:00:00', 'Asia/Tokyo'));

    $task = new Task([
        'title' => 'Prepare report',
        'priority' => 'high',
        'is_completed' => false,
        'deadline' => Carbon::parse('2026-09-23 00:30:00', 'Asia/Tokyo'),
    ]);

    $event = (new TaskCalendarEventMapper)->map($task);

    expect($event['start'])->toBe('2026-09-22T15:30:00.000000Z')
        ->and($event['extendedProps']['deadline'])->toBe($event['start']);
});

it('maps an all-day task to a date-only all-day event', function () {
    Carbon::setTestNow(Carbon::parse('2026-09-23 12:00:00', 'Asia/Tokyo'));

    // An all-day deadline is stored as the day's 00:00 in the app time zone.
    $task = new Task([
        'title' => 'Prepare report',
        'priority' => 'medium',
        'is_completed' => false,
        'is_all_day' => true,
        'deadline' => Carbon::parse('2026-09-23 00:00:00', 'Asia/Tokyo'),
    ]);
    $task->id = 7;

    $event = (new TaskCalendarEventMapper)->map($task);

    // §4.7: all-day tasks render as all-day events; the start carries the
    // date only while the deadline stays an ISO instant for the tooltip and
    // the edit prefill.
    expect($event['start'])->toBe('2026-09-23')
        ->and($event['allDay'])->toBeTrue()
        ->and($event['extendedProps']['deadline'])->toBe('2026-09-22T15:00:00.000000Z')
        ->and($event['extendedProps']['isAllDay'])->toBeTrue();
});

it('uses the expected color for each task state', function () {
    Carbon::setTestNow('2026-09-23 12:00:00');

    $mapper = new TaskCalendarEventMapper;

    $completedTask = new Task([
        'is_completed' => true,
        'deadline' => Carbon::now()->subHour(),
    ]);
    $overdueTask = new Task([
        'is_completed' => false,
        'deadline' => Carbon::now()->subHour(),
    ]);
    $dueSoonTask = new Task([
        'is_completed' => false,
        'deadline' => Carbon::now()->addHours(12),
    ]);
    $inProgressTask = new Task([
        'is_completed' => false,
        'deadline' => Carbon::now()->addDays(2),
    ]);

    expect($mapper->map($completedTask)['color'])->toBe('#9CA3AF')
        ->and($mapper->map($overdueTask)['color'])->toBe('#991B1B')
        ->and($mapper->map($dueSoonTask)['color'])->toBe('#D97706')
        ->and($mapper->map($inProgressTask)['color'])->toBe('#0369A1');
});
