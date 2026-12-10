<?php

namespace App\Application\Tasks;

use App\Enums\TaskCompletedFilter;
use App\Enums\TaskDueFilter;
use App\Enums\TaskStatusFilter;
use App\Models\Task;
use App\Models\User;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

final class TaskQuery
{
    /** @return HasMany<Task, User> */
    public function forUser(
        User $user,
        TaskFilters $filters,
    ): HasMany {
        $query = $this->applyFilters($user->tasks(), $filters);

        if ($filters->sort === null) {
            $query->latest();
        } else {
            $query->sortByTaskSort($filters->sort, $filters->direction);
        }

        // A deterministic tiebreaker keeps pages stable when created_at or
        // deadline values are equal.
        return $query->orderBy('id');
    }

    /** @return HasMany<Task, User> */
    public function forCalendar(
        User $user,
        TaskFilters $filters,
    ): HasMany {
        return $this->applyFilters($user->tasks(), $filters)
            ->latest();
    }

    /** @return HasMany<Task, User> */
    public function overdue(User $user): HasMany
    {
        return $user->tasks()
            ->filterByStatus(TaskStatusFilter::Overdue->value);
    }

    /** @return HasMany<Task, User> */
    public function incomplete(User $user): HasMany
    {
        return $user->tasks()
            ->filterByStatus(TaskStatusFilter::Incomplete->value);
    }

    /** @return HasMany<Task, User> */
    public function dueToday(User $user): HasMany
    {
        return $user->tasks()
            ->filterByDue(TaskDueFilter::Today);
    }

    /** @return HasMany<Task, User> */
    public function dueNext7(User $user): HasMany
    {
        return $user->tasks()
            ->filterByDue(TaskDueFilter::Next7);
    }

    /** @return HasMany<Task, User> */
    public function completedThisWeek(User $user): HasMany
    {
        return $user->tasks()
            ->filterByStatus(TaskStatusFilter::Done->value)
            ->filterByCompleted(TaskCompletedFilter::Week);
    }

    public function overdueCount(User $user): int
    {
        return $this->overdue($user)->count();
    }

    /**
     * Dashboard summary counts (requirements §4.6 and §6.5).
     *
     * @return array{overdue: int, dueToday: int, incomplete: int, completedWeek: int}
     */
    public function summary(User $user): array
    {
        return [
            'overdue' => $this->overdue($user)->count(),
            'dueToday' => $this->dueToday($user)->count(),
            'incomplete' => $this->incomplete($user)->count(),
            'completedWeek' => $this->completedThisWeek($user)->count(),
        ];
    }

    /**
     * Dashboard lists (requirements §4.6): overdue oldest first, due today by
     * time, and the next 7 days soonest first.
     *
     * @return array{overdue: Collection, dueToday: Collection, next7: Collection}
     */
    public function dashboardLists(User $user): array
    {
        return [
            'overdue' => $this->overdue($user)
                ->orderBy('deadline')
                ->limit(5)
                ->get(),
            'dueToday' => $this->dueToday($user)
                ->orderBy('deadline')
                ->get(),
            'next7' => $this->dueNext7($user)
                ->orderBy('deadline')
                ->limit(5)
                ->get(),
        ];
    }

    /**
     * @return array<string, int>
     */
    public function incompleteCountsByPriority(User $user): array
    {
        $counts = $this->incomplete($user)
            ->selectRaw('priority, count(*) as aggregate')
            ->groupBy('priority')
            ->pluck('aggregate', 'priority')
            ->all();

        return [
            'high' => (int) ($counts['high'] ?? 0),
            'medium' => (int) ($counts['medium'] ?? 0),
            'low' => (int) ($counts['low'] ?? 0),
        ];
    }

    /**
     * @param  HasMany<Task, User>  $query
     * @return HasMany<Task, User>
     */
    public function withinPeriod(
        HasMany $query,
        Carbon $start,
        Carbon $end,
    ): HasMany {
        return $query
            ->where('deadline', '>=', $start)
            ->where('deadline', '<', $end);
    }

    /**
     * @param  HasMany<Task, User>  $query
     * @return HasMany<Task, User>
     */
    private function applyFilters(HasMany $query, TaskFilters $filters): HasMany
    {
        return $query
            ->filterBySearch($filters->search)
            ->filterByPriority($filters->priority->value)
            ->filterByStatus($filters->status->value)
            ->filterByDue($filters->due)
            ->filterByCompleted($filters->completed);
    }
}
