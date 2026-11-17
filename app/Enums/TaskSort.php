<?php

namespace App\Enums;

enum TaskSort: string
{
    case None = '';
    case Deadline = 'deadline';
    case DeadlineDesc = '-deadline';
    case Created = 'created';
    case CreatedDesc = '-created';

    /**
     * Sort column name on the tasks table.
     */
    public function column(): string
    {
        return match ($this) {
            self::Deadline, self::DeadlineDesc => 'deadline',
            self::Created, self::CreatedDesc => 'created_at',
            self::None => 'deadline',
        };
    }

    /**
     * SQL direction for the sort: ascending by default, descending with a
     * leading `-` (e.g. `-created`).
     */
    public function direction(): string
    {
        return str_starts_with($this->value, '-') ? 'desc' : 'asc';
    }

    /**
     * Cycle used by the deadline sort button: unsorted -> asc -> desc.
     * The created-date values are URL-only, so they cycle back to unsorted.
     */
    public function next(): self
    {
        return match ($this) {
            self::None => self::Deadline,
            self::Deadline => self::DeadlineDesc,
            self::DeadlineDesc, self::Created, self::CreatedDesc => self::None,
        };
    }
}
