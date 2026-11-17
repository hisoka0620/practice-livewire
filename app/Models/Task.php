<?php

namespace App\Models;

use App\Enums\TaskSort;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

class Task extends Model
{
    use HasFactory;

    protected $fillable = [
        'title',
        'description',
        'priority',
        'is_completed',
        'deadline',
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
            'is_completed' => 'boolean',
        ];
    }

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
     * Get the deadline status attribute
     */
    protected function deadlineStatus(): Attribute
    {
        return Attribute::make(
            get: function (mixed $value, array $attributes) {
                $deadline = $this->deadline;
                $now = Carbon::now();
                $tomorrow = $now->copy()->addDay();

                return match (true) {
                    $deadline?->isPast() => 'overdue',
                    $deadline?->between($now, $tomorrow) => 'due_soon',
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
            ['title', 'description', 'priority'],
            'like',
            '%'.trim(mb_convert_kana($search, 's')).'%'
        );
    }

    #[Scope]
    protected function filterByPriority(Builder $query, string $priority = ''): void
    {
        $priority ? $query->where('priority', $priority) : $query;
    }

    #[Scope]
    protected function filterByStatus(Builder $query, string $taskStatus = ''): void
    {
        match ($taskStatus) {
            'done' => $query->where('is_completed', true),
            'incomplete' => $query->where('is_completed', false)
                ->where(fn (Builder $q) => $q->whereNull('deadline')
                    ->orWhere('deadline', '>=', Carbon::now())),
            'overdue' => $query->where('is_completed', false)->where('deadline', '<', Carbon::now()),
            default => $query,
        };
    }

    #[Scope]
    protected function sortByTaskSort(Builder $query, TaskSort $sort): void
    {
        if ($sort === TaskSort::None) {
            return;
        }

        $query->orderBy($sort->column(), $sort->direction());
    }
}
