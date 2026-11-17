<?php

namespace App\Enums;

enum TaskStatusFilter: string
{
    case All = '';
    case Done = 'done';
    case Incomplete = 'incomplete';
    case Overdue = 'overdue';

    public function label(): string
    {
        return match ($this) {
            self::All => 'All',
            self::Done => 'Done',
            self::Incomplete => 'Incomplete',
            self::Overdue => 'Overdue',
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
