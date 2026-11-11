<?php

namespace App\Application\Tasks;

use App\Enums\TaskPriority;
use App\Models\Task;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Gate;

final class TaskActions
{
    public function create(User $user, array $attributes): Task
    {
        $deadline = $attributes['deadline'] ?? null;

        $task = $user->tasks()->create([
            'title' => $attributes['title'],
            'description' => $attributes['description'] ?? null,
            'priority' => $attributes['priority'] ?? TaskPriority::Medium->value,
            // Deadlines persist in the application timezone, matching the
            // TaskForm create/update flow.
            'deadline' => blank($deadline)
                ? null
                : Carbon::parse($deadline)->setTimezone(config('app.timezone')),
        ]);

        return $task->refresh();
    }

    public function toggleCompletion(User $user, int $taskId): Task
    {
        $task = $user->tasks()->findOrFail($taskId);

        Gate::forUser($user)->authorize('update', $task);

        $task->update([
            'is_completed' => ! $task->is_completed,
        ]);

        return $task->refresh();
    }

    public function delete(User $user, int $taskId): void
    {
        $task = $user->tasks()->findOrFail($taskId);

        Gate::forUser($user)->authorize('delete', $task);

        $task->delete();
    }

    public function updateDeadline(User $user, int $taskId, Carbon $deadline): Task
    {
        $task = $user->tasks()->findOrFail($taskId);

        Gate::forUser($user)->authorize('update', $task);

        $task->fill(['deadline' => $deadline]);

        if ($task->isDirty('deadline')) {
            $task->deadline_notified_at = null;
        }

        $task->save();

        return $task->refresh();
    }
}
