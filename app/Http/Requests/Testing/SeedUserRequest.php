<?php

namespace App\Http\Requests\Testing;

use Illuminate\Foundation\Http\FormRequest;

class SeedUserRequest extends FormRequest
{
    private const SEED_TOKEN_HEADER = 'X-E2E-Seed-Token';

    public function authorize(): bool
    {
        $expected = config('e2e.token');
        $provided = (string) $this->header(self::SEED_TOKEN_HEADER);

        return is_string($expected)
            && $expected !== ''
            && hash_equals($expected, $provided);
    }

    /**
     * @return array<string, list<string>>
     */
    public function rules(): array
    {
        return [
            'email' => ['required', 'email'],
            'tasks' => ['present', 'array', 'max:250'],
            'tasks.*.title' => ['required', 'string', 'max:100', 'regex:/[^\s　]/u'],
            'tasks.*.description' => ['nullable', 'string', 'max:255'],
            'tasks.*.priority' => ['nullable', 'string', 'in:low,medium,high'],
            'tasks.*.status' => ['nullable', 'string', 'in:todo,in_progress,done'],
            'tasks.*.is_all_day' => ['nullable', 'boolean'],
            'tasks.*.deadline' => ['nullable', 'date'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'email.required' => 'A seed user email is required.',
            'email.email' => 'The seed user email must be a valid address.',
            'tasks.present' => 'The tasks payload must be present (use an empty array to seed a bare user).',
            'tasks.*.title.required' => 'Every seeded task needs a title.',
            'tasks.*.title.regex' => 'The task title must contain at least one non-space character.',
            'tasks.*.priority.in' => 'The task priority must be one of: low, medium, high.',
            'tasks.*.deadline.date' => 'The task deadline must be a parseable date (use an ISO string with an explicit offset).',
        ];
    }
}
