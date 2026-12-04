<?php

namespace App\Enums;

enum TaskPriority: string
{
    case All = '';
    case Low = 'low';
    case Medium = 'medium';
    case High = 'high';

    public function label(): string
    {
        return match ($this) {
            self::All => 'All',
            self::Low => 'Low',
            self::Medium => 'Medium',
            self::High => 'High',
        };
    }

    public static function options(): array
    {
        return collect(self::cases())
            ->mapWithKeys(fn (self $priority) => [
                $priority->value => $priority->label(),
            ])
            ->all();
    }

    /**
     * Calendar filter choices, ordered high → low like the priority legend.
     * The all-option label is kept for the compact calendar toolbar.
     *
     * @return array<string, string>
     */
    public static function calendarOptions(): array
    {
        return [
            self::All->value => 'All Priorities',
            self::High->value => self::High->label(),
            self::Medium->value => self::Medium->label(),
            self::Low->value => self::Low->label(),
        ];
    }
}
