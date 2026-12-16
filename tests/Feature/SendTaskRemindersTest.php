<?php

namespace Tests\Feature;

use App\Models\Task;
use App\Models\User;
use App\Notifications\TaskReminderNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class SendTaskRemindersTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        // Pin noon so arrange/command `now()` comparisons and all-day
        // boundaries cannot flip between setup and execution.
        $this->travelTo(Carbon::parse('2026-01-15 12:00:00'));
    }

    public function test_it_sends_push_notifications_to_users_with_due_tasks()
    {
        Notification::fake();

        $user = User::factory()->create();

        // register a dummy push subscription for the user
        $user->updatePushSubscription('https://example.test/endpoint', 'public_key', 'auth_token', 'aesgcm');

        // create a task due now for the user
        Task::factory()->for($user)->create([
            'deadline' => now(),
            'status' => 'todo',
            'is_completed' => false,
            'deadline_notified_at' => null,
        ]);

        $this->artisan('tasks:send-reminders')->assertExitCode(0);

        Notification::assertSentTo(
            [$user],
            TaskReminderNotification::class
        );
    }

    public function test_it_notifies_an_all_day_task_due_today()
    {
        Notification::fake();

        $user = User::factory()->create();
        $user->updatePushSubscription('https://example.test/endpoint', 'public_key', 'auth_token', 'aesgcm');

        // An all-day deadline is stored as the day's 00:00 (requirements §3)
        // and stays on time until the end of that day (§7).
        Task::factory()->for($user)->create([
            'deadline' => now()->startOfDay(),
            'status' => 'todo',
            'is_all_day' => true,
            'deadline_notified_at' => null,
        ]);

        $this->artisan('tasks:send-reminders')->assertExitCode(0);

        Notification::assertSentTo([$user], TaskReminderNotification::class);
    }

    public function test_it_skips_all_day_tasks_that_are_not_due_within_the_window()
    {
        Notification::fake();

        $user = User::factory()->create();
        $user->updatePushSubscription('https://example.test/endpoint', 'public_key', 'auth_token', 'aesgcm');

        // Tomorrow's all-day deadline ends after the 24h window: not notified.
        Task::factory()->for($user)->create([
            'deadline' => now()->addDay()->startOfDay(),
            'status' => 'todo',
            'is_all_day' => true,
            'deadline_notified_at' => null,
        ]);
        // An already passed all-day deadline is overdue: never notified.
        Task::factory()->for($user)->create([
            'deadline' => now()->subDay()->startOfDay(),
            'status' => 'todo',
            'is_all_day' => true,
            'deadline_notified_at' => null,
        ]);

        $this->artisan('tasks:send-reminders')->assertExitCode(0);

        Notification::assertNothingSent();
    }

    public function test_it_skips_completed_tasks()
    {
        Notification::fake();

        $user = User::factory()->create();
        $user->updatePushSubscription('https://example.test/endpoint', 'public_key', 'auth_token', 'aesgcm');

        Task::factory()->for($user)->create([
            'deadline' => now(),
            'status' => 'done',
            'completed_at' => now(),
            'deadline_notified_at' => null,
        ]);

        $this->artisan('tasks:send-reminders')->assertExitCode(0);

        Notification::assertNothingSent();
    }

    public function test_it_is_scheduled_daily_at_nine_in_tokyo()
    {
        $exitCode = Artisan::call('schedule:list');

        $output = Artisan::output();

        $this->assertSame(0, $exitCode);
        $this->assertStringContainsString('tasks:send-reminders', $output);
        $this->assertStringContainsString('0 9 * * *', $output);
    }
}
