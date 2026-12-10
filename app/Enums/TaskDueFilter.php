<?php

namespace App\Enums;

enum TaskDueFilter: string
{
    case Today = 'today';
    case Next7 = 'next7';

    public function label(): string
    {
        return match ($this) {
            self::Today => 'Due today',
            self::Next7 => 'Due in the next 7 days',
        };
    }

    /**
     * @return array<string, string>
     */
    public static function options(): array
    {
        return collect(self::cases())
            ->mapWithKeys(fn (self $due) => [
                $due->value => $due->label(),
            ])
            ->all();
    }
}
