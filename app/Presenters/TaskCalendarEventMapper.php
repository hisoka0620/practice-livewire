<?php

namespace App\Presenters;

use App\Models\Task;

final class TaskCalendarEventMapper
{
    public function map(Task $task): array
    {
        $status = str_replace('_', ' ', $task->visual_status);
        $deadlineIso = $task->deadline?->utc()->toISOString();

        return [
            'id' => (string) $task->id,
            'title' => $task->title,
            // All-day deadlines are stored as the day's 00:00 (§3); the event
            // carries a date-only start so FullCalendar treats it as an
            // all-day event on that date in the app time zone (§4.7).
            'start' => $task->is_all_day
                ? $task->deadline?->format('Y-m-d')
                : $deadlineIso,
            'allDay' => $task->is_all_day,
            'end' => null,
            'color' => $this->color($task),
            'extendedProps' => [
                'status' => $status,
                'priority' => $task->priority,
                'deadline' => $deadlineIso,
                'isAllDay' => $task->is_all_day,
                'isOverdue' => $status === 'overdue',
                'completed' => $task->is_completed,
            ],
        ];
    }

    private function color(Task $task): string
    {
        if ($task->is_completed) {
            return '#9CA3AF';
        }

        return match ($task->deadline_status) {
            'overdue' => '#991B1B',
            'due_soon' => '#D97706',
            default => '#0369A1',
        };
    }
}
