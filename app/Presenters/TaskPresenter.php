<?php

namespace App\Presenters;

use App\Enums\TaskStatus;
use App\Models\Task;
use App\Support\SearchHighlighter;

final class TaskPresenter
{
    public function __construct(
        public readonly Task $task,
        public readonly string $search = '',
    ) {}

    public function title(): string
    {
        return app(SearchHighlighter::class)->highlight($this->task->title, $this->search);
    }

    public function description(): string
    {
        return app(SearchHighlighter::class)->highlight($this->task->description, $this->search);
    }

    public function visualStatus(): string
    {
        return $this->task->visual_status;
    }

    public function priorityLabel(): string
    {
        return ucfirst($this->task->priority);
    }

    /**
     * @return array<string, bool|string>
     */
    public function priorityBadgeClasses(): array
    {
        return [
            'rounded-md px-2 py-1 text-xs font-semibold' => true,
            'bg-priority-high/15 text-orange-700 dark:text-orange-300' => $this->task->priority === 'high',
            'bg-priority-medium/15 text-blue-700 dark:text-blue-300' => $this->task->priority === 'medium',
            'bg-priority-low/15 text-zinc-700 dark:text-zinc-300' => $this->task->priority === 'low',
        ];
    }

    /**
     * Priority dot used by the Dashboard lists (§4.3 colors).
     */
    public function priorityDotClasses(): string
    {
        return match ($this->task->priority) {
            'high' => 'bg-priority-high',
            'medium' => 'bg-priority-medium',
            default => 'bg-priority-low',
        };
    }

    /**
     * @return array<string, bool|string>
     */
    public function rowClasses(): array
    {
        return [
            'rounded-md border border-zinc-200 bg-white px-4 py-3 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:hover:bg-zinc-700' => true,
            'border-red-400/40 bg-red-50 dark:bg-red-950/10' => $this->visualStatus() === 'overdue',
            'border-yellow-400/40' => $this->visualStatus() === 'due_soon',
            'opacity-75' => $this->visualStatus() === 'completed',
        ];
    }

    /**
     * @return array<string, bool|string>
     */
    public function deadlineClasses(): array
    {
        return [
            'text-zinc-600 dark:text-zinc-300' => true,
            'text-red-600! font-semibold tracking-wide dark:text-red-300!' => $this->visualStatus() === 'overdue',
            'text-yellow-600! font-semibold tracking-wide dark:text-yellow-300!' => $this->visualStatus() === 'due_soon',
        ];
    }

    public function deadlineLabel(): string
    {
        // §4.3/§4.4 deadline format: "Nov 17, 2:00 PM" (the "10:00 AM" time
        // style everywhere), rendered in the application timezone. All-day
        // deadlines show the date only ("Nov 17 (All day)", §4.4).
        if ($this->task->is_all_day) {
            return $this->task->deadline
                ? $this->task->deadline->format('M j').' (All day)'
                : 'No deadline';
        }

        return $this->task->deadline?->format('M j, g:i A') ?? 'No deadline';
    }

    public function deadlineHumanDiff(): ?string
    {
        return in_array($this->visualStatus(), ['overdue', 'due_soon'], true)
            ? $this->task->deadline_human_diff
            : null;
    }

    /**
     * The status badge shown in the Tasks list's Status column (§4.4).
     *
     * @return array{label: string, color: ?string}
     */
    public function badge(): array
    {
        return match ($this->task->status) {
            TaskStatus::InProgress => ['label' => 'In progress', 'color' => 'blue'],
            TaskStatus::Done => ['label' => 'Done', 'color' => 'green'],
            default => ['label' => 'To do', 'color' => null],
        };
    }
}
