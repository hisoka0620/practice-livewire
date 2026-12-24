<?php

namespace Tests\Feature;

use App\Models\Task;
use App\Models\User;
use App\Notifications\Channels\ReliableWebPushChannel;
use App\Notifications\TaskReminderNotification;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Notification;
use Mockery;
use Mockery\MockInterface;
use RuntimeException;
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

    public function test_it_is_scheduled_hourly_in_tokyo()
    {
        // Schedule events are registered when Artisan starts; listing them
        // populates the shared Schedule instance without running any of them.
        Artisan::call('schedule:list');

        $event = collect(app(Schedule::class)->events())
            ->first(fn ($event) => str_contains((string) $event->command, 'tasks:send-reminders'));

        $this->assertNotNull($event);
        $this->assertSame('0 * * * *', $event->getExpression());
        $this->assertSame('Asia/Tokyo', $event->timezone);
    }

    public function test_it_does_not_notify_again_when_the_command_runs_twice()
    {
        Notification::fake();

        $user = User::factory()->create();
        $user->updatePushSubscription('https://example.test/endpoint', 'public_key', 'auth_token', 'aesgcm');

        $task = Task::factory()->for($user)->create([
            'deadline' => now(),
            'status' => 'todo',
            'is_completed' => false,
            'deadline_notified_at' => null,
        ]);
        $futureTask = Task::factory()->for($user)->create([
            'deadline' => now()->addDays(2),
            'status' => 'todo',
            'is_completed' => false,
            'deadline_notified_at' => null,
        ]);

        $this->artisan('tasks:send-reminders')->assertExitCode(0);

        $this->assertSame(1, Notification::sent($user, TaskReminderNotification::class)->count());
        $firstStamp = $task->fresh()->deadline_notified_at;
        $this->assertNotNull($firstStamp);
        $this->assertNotNull($task->fresh()->reminder_claim_token);
        $this->assertTrue(Carbon::parse($firstStamp)->eq(now()));

        $this->artisan('tasks:send-reminders')->assertExitCode(0);

        $this->assertSame(1, Notification::sent($user, TaskReminderNotification::class)->count());
        $this->assertSame($firstStamp, $task->fresh()->deadline_notified_at);
        $this->assertNull($futureTask->fresh()->deadline_notified_at);
    }

    public function test_it_rolls_back_the_notified_stamp_when_sending_fails_and_can_retry()
    {
        // Notification::fake() can never fail, so fail at the channel
        // boundary instead: send() throwing propagates through the
        // per-user transaction, which rolls the claim back.
        $this->mock(ReliableWebPushChannel::class, function (MockInterface $mock) {
            $mock->shouldReceive('send')
                ->atLeast()
                ->once()
                ->andThrow(new RuntimeException('Simulated push channel failure.'));
        });

        $user = User::factory()->create();
        $user->updatePushSubscription('https://example.test/endpoint', 'public_key', 'auth_token', 'aesgcm');

        $task = Task::factory()->for($user)->create([
            'deadline' => now(),
            'status' => 'todo',
            'is_completed' => false,
            'deadline_notified_at' => null,
        ]);

        $this->artisan('tasks:send-reminders')->assertExitCode(0);

        // The sync failure rolls back the whole claim (stamp and token) as
        // part of the per-user transaction. In database-queue mode, the
        // asynchronous final failure is released by failed() instead.
        $this->assertNull($task->fresh()->deadline_notified_at);
        $this->assertNull($task->fresh()->reminder_claim_token);

        Notification::fake();

        $this->artisan('tasks:send-reminders')->assertExitCode(0);

        Notification::assertSentTo([$user], TaskReminderNotification::class);
        $this->assertNotNull($task->fresh()->deadline_notified_at);
        $this->assertNotNull($task->fresh()->reminder_claim_token);
    }

    public function test_a_failing_user_does_not_prevent_notifications_to_other_users()
    {
        $failingUser = User::factory()->create();
        $failingUser->updatePushSubscription('https://example.test/failing', 'public_key', 'auth_token', 'aesgcm');
        $failingTask = Task::factory()->for($failingUser)->create([
            'deadline' => now(),
            'status' => 'todo',
            'is_completed' => false,
            'deadline_notified_at' => null,
        ]);

        $healthyUser = User::factory()->create();
        $healthyUser->updatePushSubscription('https://example.test/healthy', 'public_key', 'auth_token', 'aesgcm');
        $healthyTask = Task::factory()->for($healthyUser)->create([
            'deadline' => now(),
            'status' => 'todo',
            'is_completed' => false,
            'deadline_notified_at' => null,
        ]);

        $this->mock(ReliableWebPushChannel::class, function (MockInterface $mock) use ($failingUser) {
            $mock->shouldReceive('send')
                ->with(Mockery::on(fn ($notifiable) => $notifiable->id === $failingUser->id), Mockery::any())
                ->andThrow(new RuntimeException('Simulated push channel failure.'));
            $mock->shouldReceive('send')
                ->with(Mockery::on(fn ($notifiable) => $notifiable->id !== $failingUser->id), Mockery::any())
                ->andReturnNull();
        });

        $this->artisan('tasks:send-reminders')->assertExitCode(0);

        $this->assertNull($failingTask->fresh()->deadline_notified_at);
        $this->assertNull($failingTask->fresh()->reminder_claim_token);
        $this->assertNotNull($healthyTask->fresh()->deadline_notified_at);
        $this->assertNotNull($healthyTask->fresh()->reminder_claim_token);
    }
}
