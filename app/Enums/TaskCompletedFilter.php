<?php

namespace App\Enums;

enum TaskCompletedFilter: string
{
    case Week = 'week';

    public function label(): string
    {
        return match ($this) {
            self::Week => 'Completed this week',
        };
    }

    /**
     * @return array<string, string>
     */
    public static function options(): array
    {
        return collect(self::cases())
            ->mapWithKeys(fn (self $completed) => [
                $completed->value => $completed->label(),
            ])
            ->all();
    }
}
