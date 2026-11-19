<?php

namespace App\Application\Tasks;

use App\Enums\TaskCompletedFilter;
use App\Enums\TaskDueFilter;
use App\Models\User;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

final class TaskQuery
{
    public function forUser(
        User $user,
        TaskFilters $filters,
    ): HasMany {
        return $user->tasks()
            ->filterBySearch($filters->search)
            ->filterByPriority($filters->priority->value)
            ->filterByStatus($filters->status->value)
            ->filterByDue($filters->due)
            ->filterByCompleted($filters->completed)
            ->sortByTaskSort($filters->sort, $filters->direction)
            ->latest();
    }

    public function forCalendar(
        User $user,
        TaskFilters $filters,
    ): HasMany {
        return $user->tasks()
            ->filterBySearch($filters->search)
            ->filterByPriority($filters->priority->value)
            ->filterByStatus($filters->status->value)
            ->latest();
    }

    public function overdueCount(User $user): int
    {
        return $user->tasks()
            ->filterByStatus('overdue')
            ->count();
    }

    /**
     * Dashboard summary counts (requirements §4.6 and §6.5).
     *
     * @return array{overdue: int, dueToday: int, incomplete: int, completedWeek: int}
     */
    public function summary(User $user): array
    {
        return [
            'overdue' => $user->tasks()
                ->filterByStatus('overdue')
                ->count(),
            'dueToday' => $user->tasks()
                ->filterByDue(TaskDueFilter::Today)
                ->count(),
            'incomplete' => $user->tasks()
                ->filterByStatus('incomplete')
                ->count(),
            'completedWeek' => $user->tasks()
                ->filterByStatus('done')
                ->filterByCompleted(TaskCompletedFilter::Week)
                ->count(),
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
            'overdue' => $user->tasks()
                ->filterByStatus('overdue')
                ->orderBy('deadline')
                ->limit(5)
                ->get(),
            'dueToday' => $user->tasks()
                ->filterByDue(TaskDueFilter::Today)
                ->orderBy('deadline')
                ->get(),
            'next7' => $user->tasks()
                ->filterByDue(TaskDueFilter::Next7)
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
        $counts = $user->tasks()
            ->filterByStatus('incomplete')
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

    public function withinPeriod(
        HasMany $query,
        Carbon $start,
        Carbon $end,
    ): HasMany {
        return $query
            ->where('deadline', '>=', $start)
            ->where('deadline', '<', $end);
    }
}
