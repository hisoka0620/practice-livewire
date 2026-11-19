<?php

namespace App\Enums;

enum TaskStatusFilter: string
{
    case All = '';
    case Incomplete = 'incomplete';
    case Overdue = 'overdue';
    case Todo = 'todo';
    case InProgress = 'in_progress';
    case Done = 'done';

    public function label(): string
    {
        return match ($this) {
            self::All => 'All',
            self::Incomplete => 'Incomplete',
            self::Overdue => 'Overdue',
            self::Todo => TaskStatus::Todo->label(),
            self::InProgress => TaskStatus::InProgress->label(),
            self::Done => TaskStatus::Done->label(),
        };
    }

    public static function options(): array
    {
        return collect(self::cases())
            ->mapWithKeys(fn (self $status) => [
                $status->value => $status->label(),
            ])
            ->all();
    }
}
