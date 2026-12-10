<?php

namespace App\Enums;

enum TaskSort: string
{
    case Deadline = 'deadline';
    case Created = 'created';

    /**
     * Sort column name on the tasks table.
     */
    public function column(): string
    {
        return match ($this) {
            self::Deadline => 'deadline',
            self::Created => 'created_at',
        };
    }
}
