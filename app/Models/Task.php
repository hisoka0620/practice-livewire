<?php

namespace App\Models;

use App\Enums\TaskCompletedFilter;
use App\Enums\TaskDueFilter;
use App\Enums\TaskSort;
use App\Enums\TaskSortDirection;
use App\Enums\TaskStatus;
use Database\Factories\TaskFactory;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int $user_id
 * @property string $title
 * @property string|null $description
 * @property string $priority
 * @property TaskStatus $status
 * @property Carbon|null $completed_at
 * @property Carbon|null $deadline
 * @property bool $is_all_day
 * @property bool $is_completed
 * @property string $deadline_status
 * @property string|null $deadline_color_class
 * @property string|null $deadline_human_diff
 * @property string $visual_status
 * @property User|null $user
 *
 * @method static Builder<Task> filterBySearch(string $search = '')
 * @method static Builder<Task> filterByPriority(string $priority = '')
 * @method static Builder<Task> whereOverdue()
 * @method static Builder<Task> whereIncomplete()
 * @method static Builder<Task> filterByStatus(string $taskStatus = '')
 * @method static Builder<Task> filterByDue(TaskDueFilter|null $due)
 * @method static Builder<Task> filterByCompleted(TaskCompletedFilter|null $completed)
 * @method static Builder<Task> sortByTaskSort(TaskSort|null $sort, TaskSortDirection $direction = TaskSortDirection::Asc)
 */
class Task extends Model
{
    /** @use HasFactory<TaskFactory> */
    use HasFactory;

    protected $fillable = [
        'title',
        'description',
        'priority',
        'status',
        'completed_at',
        'deadline',
        'is_all_day',
        // Legacy completion flag (virtual attribute below). Kept mass-
        // assignable so factories and existing attribute writes map to the
        // completion business rule; the completion time itself is only set
        // through this mapping.
        'is_completed',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'deadline' => 'datetime',
            'completed_at' => 'datetime',
            'status' => TaskStatus::class,
            'is_all_day' => 'boolean',
        ];
    }

    /**
     * Legacy completion flag, derived from the status field (requirements §3).
     * Setting it maps to the completion business rule: done status plus the
     * current time, or an undone state with the completion time cleared.
     */
    protected function isCompleted(): Attribute
    {
        return Attribute::make(
            get: fn (mixed $value, array $attributes) => ($attributes['status'] ?? null) === TaskStatus::Done->value,
            set: fn (mixed $value) => $value
                ? [
                    'status' => TaskStatus::Done->value,
                    'completed_at' => Carbon::now(),
                ]
                : [
                    'status' => TaskStatus::Todo->value,
                    'completed_at' => null,
                ],
        );
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * If the value is an empty string, convert it to null
     */
    protected function deadline(): Attribute
    {
        return Attribute::make(
            set: fn ($value) => blank($value) ? null : $value,
        );
    }

    /**
     * Get the deadline status attribute.
     *
     * All-day deadlines stay on time until the end of their day
     * (requirements §3), so the comparison uses the day's end.
     */
    protected function deadlineStatus(): Attribute
    {
        return Attribute::make(
            get: function (mixed $value, array $attributes) {
                $deadline = $this->deadline;

                if ($deadline === null) {
                    return 'in_progress';
                }

                $now = Carbon::now();
                $effective = $this->is_all_day
                    ? $deadline->copy()->endOfDay()
                    : $deadline;
                $tomorrow = $now->copy()->addDay();

                return match (true) {
                    $effective->isPast() => 'overdue',
                    $effective->between($now, $tomorrow) => 'due_soon',
                    default => 'in_progress',
                };
            }
        );
    }

    /**
     * Get the deadline color class attribute
     */
    protected function deadlineColorClass(): Attribute
    {
        return Attribute::make(
            get: function (mixed $value, array $attributes) {
                return match ($this->deadline_status) {
                    'overdue' => 'text-red-600!',
                    'due_soon' => 'text-yellow-600!',
                    default => null,
                };
            }
        );
    }

    /**
     * Get the human readable deadline diff
     */
    protected function deadlineHumanDiff(): Attribute
    {
        return Attribute::make(
            get: fn (mixed $value, array $attributes) => $this->deadline?->diffForHumans(),
        );
    }

    /**
     * Get the visual status attribute
     */
    protected function visualStatus(): Attribute
    {
        return Attribute::make(
            get: fn () => $this->is_completed
            ? 'completed'
            : $this->deadline_status
        );
    }

    #[Scope]
    protected function filterBySearch(Builder $query, string $search = ''): void
    {
        if (blank(mb_convert_kana($search, 's'))) {
            return;
        }

        $query->whereAny(
            ['title', 'description'],
            'like',
            '%'.trim(mb_convert_kana($search, 's')).'%'
        );
    }

    #[Scope]
    protected function filterByPriority(Builder $query, string $priority = ''): void
    {
        $priority ? $query->where('priority', $priority) : $query;
    }

    /**
     * Incomplete tasks whose deadline has passed. All-day deadlines stay on
     * time until the end of their day, so their day start is compared instead.
     */
    #[Scope]
    protected function whereOverdue(Builder $query): void
    {
        $now = Carbon::now();
        $todayStart = $now->copy()->startOfDay();

        $query->where(function (Builder $q) use ($now, $todayStart) {
            $q->where(function (Builder $q) use ($todayStart) {
                $q->where('is_all_day', true)->where('deadline', '<', $todayStart);
            })->orWhere(function (Builder $q) use ($now) {
                $q->where('is_all_day', false)->where('deadline', '<', $now);
            });
        });
    }

    /**
     * Tasks whose status is not Done, including overdue tasks and tasks
     * without a deadline (requirements §5.3).
     */
    #[Scope]
    protected function whereIncomplete(Builder $query): void
    {
        $query->where('status', '!=', TaskStatus::Done->value);
    }

    #[Scope]
    protected function filterByStatus(Builder $query, string $taskStatus = ''): void
    {
        match ($taskStatus) {
            'incomplete' => $query->whereIncomplete(),
            'overdue' => $query->whereIncomplete()->whereOverdue(),
            'todo' => $query->where('status', TaskStatus::Todo->value),
            'in_progress' => $query->where('status', TaskStatus::InProgress->value),
            'done' => $query->where('status', TaskStatus::Done->value),
            default => $query,
        };
    }

    /**
     * URL-only conditions from Dashboard links (requirements §5.3 and §6.5).
     */
    #[Scope]
    protected function filterByDue(Builder $query, ?TaskDueFilter $due): void
    {
        $now = Carbon::now();
        $todayStart = $now->copy()->startOfDay();
        $tomorrowStart = $todayStart->copy()->addDay();

        match ($due) {
            TaskDueFilter::Today => $query->whereIncomplete()
                ->where(function (Builder $q) use ($now, $todayStart, $tomorrowStart) {
                    $q->where(function (Builder $q) use ($todayStart, $tomorrowStart) {
                        $q->where('is_all_day', true)
                            ->where('deadline', '>=', $todayStart)
                            ->where('deadline', '<', $tomorrowStart);
                    })->orWhere(function (Builder $q) use ($now, $tomorrowStart) {
                        $q->where('is_all_day', false)
                            ->where('deadline', '>=', $now)
                            ->where('deadline', '<', $tomorrowStart);
                    });
                }),
            TaskDueFilter::Next7 => $query->whereIncomplete()
                ->where('deadline', '>=', $tomorrowStart)
                ->where('deadline', '<', $tomorrowStart->copy()->addDays(7)),
            null => $query,
        };
    }

    #[Scope]
    protected function filterByCompleted(
        Builder $query,
        ?TaskCompletedFilter $completed,
    ): void {
        if ($completed === null) {
            return;
        }

        $now = Carbon::now();
        $weekStart = $now->copy()->startOfWeek(Carbon::SUNDAY);

        $query->whereNotNull('completed_at')
            ->where('completed_at', '>=', $weekStart)
            ->where('completed_at', '<=', $now);
    }

    #[Scope]
    protected function sortByTaskSort(
        Builder $query,
        ?TaskSort $sort,
        TaskSortDirection $direction = TaskSortDirection::Asc,
    ): void {
        if ($sort === null) {
            return;
        }

        $query->orderBy($sort->column(), $direction->value);
    }
}
