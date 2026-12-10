<?php

namespace Database\Factories;

use App\Enums\TaskStatus;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\Task>
 */
class TaskFactory extends Factory
{
    /**
     * Define the model state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $status = fake()->randomElement(TaskStatus::cases());

        return [
            'title' => fake()->sentence(),
            'description' => fake()->paragraph(),
            'priority' => fake()->randomElement(['low', 'medium', 'high']),
            'deadline' => fake()->dateTimeBetween('-6 month', '+6 month'),
            'status' => $status,
            // The completion rule (§3) requires done ⇔ completion time set.
            'completed_at' => $status === TaskStatus::Done
                ? fake()->dateTimeBetween('-1 month', 'now')
                : null,
            // All-day deadlines must be stored as the day's 00:00, so the
            // default stays false and tests opt in explicitly.
            'is_all_day' => false,
        ];
    }
}
