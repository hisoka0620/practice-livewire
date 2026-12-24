<?php

namespace App\Application\Tasks;

use App\Enums\TaskPriority;
use App\Enums\TaskStatus;
use App\Models\Task;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

final class TaskActions
{
    public function create(User $user, array $attributes): Task
    {
        $deadline = $attributes['deadline'] ?? null;
        $isAllDay = (bool) ($attributes['is_all_day'] ?? false);

        $task = $user->tasks()->create([
            'title' => $attributes['title'],
            'description' => $attributes['description'] ?? null,
            'priority' => $attributes['priority'] ?? TaskPriority::Medium->value,
            'status' => $attributes['status'] ?? TaskStatus::Todo->value,
            'is_all_day' => $isAllDay,
            // Deadlines persist in the application timezone, matching the
            // TaskForm create/update flow. All-day deadlines normalize to the
            // day's start (requirements §3).
            'deadline' => blank($deadline)
                ? null
                : $this->normalizeDeadline($deadline, $isAllDay),
        ]);

        if ($task->status === TaskStatus::Done && $task->completed_at === null) {
            $task->forceFill(['completed_at' => Carbon::now()])->save();
        }

        return $task->refresh();
    }

    public function toggleCompletion(User $user, int $taskId): Task
    {
        $task = $user->tasks()->findOrFail($taskId);

        Gate::forUser($user)->authorize('update', $task);

        if ($task->is_completed) {
            $task->forceFill([
                'status' => TaskStatus::Todo,
                'completed_at' => null,
            ])->save();
        } else {
            $task->forceFill([
                'status' => TaskStatus::Done,
                'completed_at' => Carbon::now(),
            ])->save();
        }

        return $task->refresh();
    }

    /**
     * Restore a task's completion state that existed before it was completed
     * (the Undo action, requirements §6.3). The previous values are validated
     * before being applied: the status must be a valid enum value, the
     * completion time must be empty or in the past, and both must agree with
     * the completion rule in §3.
     *
     * @throws ValidationException when the previous values are invalid
     */
    public function undoCompletion(
        User $user,
        int $taskId,
        ?string $previousStatus,
        ?string $previousCompletedAt,
    ): Task {
        $task = $user->tasks()->findOrFail($taskId);

        Gate::forUser($user)->authorize('update', $task);

        $status = TaskStatus::tryFrom((string) $previousStatus);
        $completedAt = blank($previousCompletedAt)
            ? null
            : Carbon::parse($previousCompletedAt);

        $consistent = $status !== null
            && ($completedAt === null || $completedAt->isPast())
            && ($status === TaskStatus::Done) === ($completedAt !== null);

        if (! $consistent) {
            throw ValidationException::withMessages([
                'task' => ['The previous completion state is invalid.'],
            ]);
        }

        $task->forceFill([
            'status' => $status,
            'completed_at' => $completedAt,
        ])->save();

        return $task->refresh();
    }

    public function delete(User $user, int $taskId): void
    {
        $task = $user->tasks()->findOrFail($taskId);

        Gate::forUser($user)->authorize('delete', $task);

        $task->delete();
    }

    public function updateDeadline(User $user, int $taskId, Carbon $deadline, bool $isAllDay = false): Task
    {
        $task = $user->tasks()->findOrFail($taskId);

        Gate::forUser($user)->authorize('update', $task);

        $task->fill([
            'deadline' => $this->normalizeDeadline($deadline, $isAllDay),
            'is_all_day' => $isAllDay,
        ]);

        // Toggling all-day changes the effective deadline (start vs end of
        // day) even when the stored date itself is unchanged.
        if ($task->isDirty('deadline') || $task->isDirty('is_all_day')) {
            $task->deadline_notified_at = null;
            $task->reminder_claim_token = null;
        }

        $task->save();

        return $task->refresh();
    }

    private function normalizeDeadline(string|Carbon $deadline, bool $isAllDay): Carbon
    {
        $parsed = $deadline instanceof Carbon
            ? $deadline->copy()
            : Carbon::parse($deadline);

        $parsed->setTimezone(config('app.timezone'));

        return $isAllDay ? $parsed->startOfDay() : $parsed;
    }
}
