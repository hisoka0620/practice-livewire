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

    /**
     * Calendar filter choices. The calendar does not offer the derived
     * `todo` / `in_progress` options that the Tasks status dropdown lists.
     *
     * @return array<string, string>
     */
    public static function calendarOptions(): array
    {
        return [
            self::All->value => 'All Statuses',
            self::Incomplete->value => self::Incomplete->label(),
            self::Overdue->value => self::Overdue->label(),
            self::Done->value => self::Done->label(),
        ];
    }
}
