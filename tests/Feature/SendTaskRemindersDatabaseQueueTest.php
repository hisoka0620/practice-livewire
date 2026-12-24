<?php

namespace Tests\Feature;

use App\Models\Task;
use App\Models\User;
use App\Notifications\Channels\ReliableWebPushChannel;
use App\Notifications\TaskReminderNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Notifications\SendQueuedNotifications;
use Illuminate\Queue\Console\WorkCommand;
use Illuminate\Queue\DatabaseQueue;
use Illuminate\Queue\Events\JobQueued;
use Illuminate\Queue\Events\JobQueueing;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;
use Mockery;
use Mockery\MockInterface;
use Monolog\Handler\TestHandler;
use RuntimeException;
use Tests\TestCase;

/**
 * Database-queue coverage for the task reminder pipeline.
 *
 * The worker is exercised in-process with `queue:work --once`, bounded to a
 * single job attempt on the push-notifications queue. This does not start a
 * resident or external worker process; only the WebPush channel boundary is
 * mocked so no real push traffic occurs. The tests/AGENTS.md rule
 * against starting real (resident/external) queue workers is respected by
 * keeping every run inside the test process and stopping after one job.
 *
 * Behaviours that Phase B4/B5/B6 will change (stamp retained after final
 * failure, no Notification::failed() hook, backoff 900 tail) are pinned as
 * characterization tests of the current implementation, marked as such.
 */
class SendTaskRemindersDatabaseQueueTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->travelTo(Carbon::parse('2026-01-15 12:00:00'));
    }

    public function test_it_queues_the_reminder_on_the_database_push_notifications_queue_without_sending_immediately(): void
    {
        $this->mock(ReliableWebPushChannel::class, function (MockInterface $mock) {
            $mock->shouldReceive('send')->never();
        });

        $this->useDatabaseQueueConnection();

        $user = $this->createUserWithSubscription();
        $firstTask = $this->createDueTask($user);
        $secondTask = $this->createDueTask($user);

        $this->artisan('tasks:send-reminders')->assertExitCode(0);

        $job = DB::table('jobs')->sole();
        $this->assertSame('push-notifications', $job->queue);
        $this->assertSame(0, (int) $job->attempts);
        $this->assertNull($job->reserved_at);
        $this->assertLessThanOrEqual(now()->getTimestamp(), (int) $job->available_at);
        $this->assertSame(0, DB::table('failed_jobs')->count());

        $queuedJob = $this->unserializeQueuedJob($job->payload);
        $this->assertInstanceOf(SendQueuedNotifications::class, $queuedJob);
        $this->assertSame(3, $queuedJob->tries);
        $this->assertInstanceOf(TaskReminderNotification::class, $queuedJob->notification);
        $this->assertSame(2, $this->readDueCount($queuedJob->notification));

        // The claim is stamped (with its ownership token) before the job is
        // queued, and the queued notification carries exactly that claim.
        $claimToken = $this->readClaimToken($queuedJob->notification);
        $this->assertNotNull($claimToken);
        $this->assertTrue(Str::isUuid($claimToken));
        $this->assertEqualsCanonicalizing(
            [$firstTask->id, $secondTask->id],
            $this->readTaskIds($queuedJob->notification),
        );

        $this->assertNotNull($firstTask->fresh()->deadline_notified_at);
        $this->assertSame($claimToken, $firstTask->fresh()->reminder_claim_token);
        $this->assertNotNull($secondTask->fresh()->deadline_notified_at);
        $this->assertSame($claimToken, $secondTask->fresh()->reminder_claim_token);
    }

    public function test_the_worker_sends_the_queued_reminder_and_removes_the_job(): void
    {
        $this->useDatabaseQueueConnection();

        $user = $this->createUserWithSubscription();
        $task = $this->createDueTask($user);

        $this->mock(ReliableWebPushChannel::class, function (MockInterface $mock) use ($user) {
            $mock->shouldReceive('send')
                ->once()
                ->with(Mockery::on(fn ($notifiable) => $notifiable->id === $user->id), Mockery::any())
                ->andReturnNull();
        });

        $this->artisan('tasks:send-reminders')->assertExitCode(0);
        $this->assertSame(1, DB::table('jobs')->count());

        $this->runQueueWorkerOnce();

        $this->assertSame(0, DB::table('jobs')->count());
        $this->assertSame(0, DB::table('failed_jobs')->count());
        $this->assertNotNull($task->fresh()->deadline_notified_at);
    }

    public function test_a_worker_exception_releases_the_job_with_backoff_and_keeps_the_stamp(): void
    {
        $this->useDatabaseQueueConnection();

        $user = $this->createUserWithSubscription();
        $task = $this->createDueTask($user);
        $dispatchedAt = now()->getTimestamp();

        $this->mock(ReliableWebPushChannel::class, function (MockInterface $mock) {
            $mock->shouldReceive('send')
                ->atLeast()
                ->once()
                ->andThrow(new RuntimeException('Simulated push channel failure.'));
        });

        $this->artisan('tasks:send-reminders')->assertExitCode(0);
        $claimToken = $task->fresh()->reminder_claim_token;
        $this->assertNotNull($claimToken);

        $this->runQueueWorkerOnce();

        $job = DB::table('jobs')->sole();
        $this->assertSame('push-notifications', $job->queue);
        $this->assertSame(1, (int) $job->attempts);
        $this->assertNull($job->reserved_at);
        $this->assertSame($dispatchedAt + 60, (int) $job->available_at);
        $this->assertSame(0, DB::table('failed_jobs')->count());

        // An intermediate failure only releases the job for retry; the claim
        // (stamp and token) stays intact until the final failure.
        $this->assertNotNull($task->fresh()->deadline_notified_at);
        $this->assertSame($claimToken, $task->fresh()->reminder_claim_token);
    }

    public function test_the_job_is_retried_after_backoff_and_released_with_the_next_backoff(): void
    {
        $this->useDatabaseQueueConnection();

        $user = $this->createUserWithSubscription();
        $task = $this->createDueTask($user);
        $base = Carbon::parse('2026-01-15 12:00:00')->getTimestamp();

        $this->mock(ReliableWebPushChannel::class, function (MockInterface $mock) {
            $mock->shouldReceive('send')
                ->atLeast()
                ->once()
                ->andThrow(new RuntimeException('Simulated push channel failure.'));
        });

        $this->artisan('tasks:send-reminders')->assertExitCode(0);

        $this->runQueueWorkerOnce();
        $this->assertSame($base + 60, (int) DB::table('jobs')->sole()->available_at);

        $this->travelTo(Carbon::createFromTimestamp($base + 61));

        $this->runQueueWorkerOnce();

        $job = DB::table('jobs')->sole();
        $this->assertSame(2, (int) $job->attempts);
        $this->assertSame($base + 61 + 300, (int) $job->available_at);
        $this->assertNotNull($task->fresh()->deadline_notified_at);
    }

    public function test_it_releases_the_claim_and_moves_to_failed_jobs_after_max_tries(): void
    {
        $this->useDatabaseQueueConnection();

        $user = $this->createUserWithSubscription();
        $task = $this->createDueTask($user);
        $base = Carbon::parse('2026-01-15 12:00:00')->getTimestamp();

        $this->mock(ReliableWebPushChannel::class, function (MockInterface $mock) {
            $mock->shouldReceive('send')
                ->atLeast()
                ->once()
                ->andThrow(new RuntimeException('Simulated push channel failure.'));
        });

        $this->artisan('tasks:send-reminders')->assertExitCode(0);

        $this->runQueueWorkerOnce();

        $this->travelTo(Carbon::createFromTimestamp($base + 61));
        $this->runQueueWorkerOnce();

        $this->travelTo(Carbon::createFromTimestamp($base + 61 + 301));
        $this->runQueueWorkerOnce();

        $this->assertSame(0, DB::table('jobs')->count());

        $failedJob = DB::table('failed_jobs')->sole();
        $this->assertSame('database', $failedJob->connection);
        $this->assertSame('push-notifications', $failedJob->queue);

        // The terminal failure ran the notification's failed() hook, which
        // releases this job's claim so a later command can claim the task
        // again while it is still inside the notification window.
        $this->assertTrue(method_exists(TaskReminderNotification::class, 'failed'));
        $this->assertNull($task->fresh()->deadline_notified_at);
        $this->assertNull($task->fresh()->reminder_claim_token);
    }

    public function test_notification_retry_configuration_matches_the_current_implementation(): void
    {
        $notification = new TaskReminderNotification([42], 1, 'claim-token');

        $this->assertSame([42], $this->readTaskIds($notification));
        $this->assertSame('claim-token', $this->readClaimToken($notification));

        // backoff is trimmed to the two delays reachable with tries=3:
        // after failure 1 wait 60s, after failure 2 wait 300s, failure 3 is
        // terminal. The former unreachable 900 tail was removed in B5.
        $this->assertSame(3, $notification->tries);
        $this->assertSame([60, 300], $notification->backoff());

        $queuedJob = new SendQueuedNotifications(new User, $notification, [ReliableWebPushChannel::class]);

        $this->assertSame(3, $queuedJob->tries);
        $this->assertSame([60, 300], $queuedJob->backoff());
    }

    public function test_it_does_not_queue_a_task_with_a_legacy_stamp_only_claim(): void
    {
        $this->useDatabaseQueueConnection();

        $user = $this->createUserWithSubscription();
        $legacyClaimedTask = $this->createDueTask($user);
        $legacyClaimedTask->forceFill([
            'deadline_notified_at' => now(),
            'reminder_claim_token' => null,
        ])->save();

        $this->artisan('tasks:send-reminders')->assertExitCode(0);

        $this->assertSame(0, DB::table('jobs')->count());
        $this->assertNotNull($legacyClaimedTask->fresh()->deadline_notified_at);
        $this->assertNull($legacyClaimedTask->fresh()->reminder_claim_token);
    }

    public function test_it_queues_only_the_tasks_it_actually_claimed(): void
    {
        $this->useDatabaseQueueConnection();

        $user = $this->createUserWithSubscription();
        $unclaimedTask = $this->createDueTask($user);
        $alreadyClaimedTask = $this->createDueTask($user);
        $alreadyClaimedTask->forceFill([
            'deadline_notified_at' => now(),
            'reminder_claim_token' => 'existing-token',
        ])->save();

        $this->artisan('tasks:send-reminders')->assertExitCode(0);

        $queuedJob = $this->unserializeQueuedJob(DB::table('jobs')->sole()->payload);
        $this->assertSame([$unclaimedTask->id], $this->readTaskIds($queuedJob->notification));
        $this->assertSame(1, $this->readDueCount($queuedJob->notification));
        $this->assertSame('existing-token', $alreadyClaimedTask->fresh()->reminder_claim_token);
    }

    public function test_a_stale_jobs_failure_does_not_release_a_newer_claim(): void
    {
        $user = User::factory()->create();
        $task = Task::factory()->for($user)->create();

        $task->forceFill([
            'deadline_notified_at' => now(),
            'reminder_claim_token' => 'token-a',
        ])->save();

        // A deadline change releases the claim, then a newer job claims it.
        $task->forceFill([
            'deadline_notified_at' => null,
            'reminder_claim_token' => null,
        ])->save();

        $newerStamp = now()->addMinute();
        $task->forceFill([
            'deadline_notified_at' => $newerStamp,
            'reminder_claim_token' => 'token-b',
        ])->save();

        $staleNotification = new TaskReminderNotification([$task->id], 1, 'token-a');
        $staleNotification->failed(new RuntimeException('Simulated final failure.'));

        $this->assertSame('token-b', $task->fresh()->reminder_claim_token);
        $this->assertEquals($newerStamp, $task->fresh()->deadline_notified_at);
    }

    public function test_failed_releases_only_tasks_still_carrying_the_same_token(): void
    {
        $user = User::factory()->create();
        $firstTask = Task::factory()->for($user)->create();
        $secondTask = Task::factory()->for($user)->create();
        $thirdTask = Task::factory()->for($user)->create();

        foreach ([$firstTask, $secondTask, $thirdTask] as $task) {
            $task->forceFill([
                'deadline_notified_at' => now(),
                'reminder_claim_token' => 'shared-token',
            ])->save();
        }

        // One task was re-claimed under a different token in the meantime.
        $secondTask->forceFill(['reminder_claim_token' => 'other-token'])->save();

        $notification = new TaskReminderNotification(
            [$firstTask->id, $secondTask->id, $thirdTask->id],
            3,
            'shared-token',
        );
        $notification->failed(new RuntimeException('Simulated final failure.'));

        $this->assertNull($firstTask->fresh()->deadline_notified_at);
        $this->assertNull($firstTask->fresh()->reminder_claim_token);
        $this->assertNotNull($secondTask->fresh()->deadline_notified_at);
        $this->assertSame('other-token', $secondTask->fresh()->reminder_claim_token);
        $this->assertNull($thirdTask->fresh()->deadline_notified_at);
        $this->assertNull($thirdTask->fresh()->reminder_claim_token);
    }

    public function test_the_dev_worker_processes_push_notifications_before_default_within_retry_after(): void
    {
        $composer = json_decode(file_get_contents(base_path('composer.json')), true);
        $devScript = implode(' ', $composer['scripts']['dev'] ?? []);

        $this->assertStringContainsString('queue:listen', $devScript);
        $this->assertStringContainsString('--queue=push-notifications,default', $devScript);
        $this->assertStringContainsString('--tries=3', $devScript);
        $this->assertMatchesRegularExpression('/--timeout=(\d+)/', $devScript);

        preg_match('/--timeout=(\d+)/', $devScript, $matches);
        $workerTimeout = (int) $matches[1];

        // A reserved job must not expire (retry_after) while a worker with
        // this timeout may still be running it.
        $this->assertSame(60, $workerTimeout);
        $this->assertGreaterThan($workerTimeout, (int) config('queue.connections.database.retry_after'));
    }

    public function test_it_counts_claimed_tasks_in_the_command_output(): void
    {
        $this->useDatabaseQueueConnection();

        $user = $this->createUserWithSubscription();
        $firstTask = $this->createDueTask($user);
        $secondTask = $this->createDueTask($user);

        $exitCode = Artisan::call('tasks:send-reminders');

        $this->assertSame(0, $exitCode);
        $this->assertStringContainsString('Notified task count: 2', Artisan::output());
        $this->assertSame(1, DB::table('jobs')->count());
        $this->assertNotNull($firstTask->fresh()->reminder_claim_token);
        $this->assertSame(
            $firstTask->fresh()->reminder_claim_token,
            $secondTask->fresh()->reminder_claim_token,
        );
    }

    public function test_a_failure_before_queue_insert_rolls_back_the_claim(): void
    {
        $this->captureLogRecords();
        $this->useDatabaseQueueConnection();

        $user = $this->createUserWithSubscription();
        $task = $this->createDueTask($user);

        // Fires inside the transaction after the claim UPDATE but before
        // the Database Queue INSERT callback runs.
        Event::listen(JobQueueing::class, function () {
            throw new RuntimeException('Simulated failure before queue insert.');
        });

        $exitCode = Artisan::call('tasks:send-reminders');

        $this->assertSame(0, $exitCode);
        $this->assertStringContainsString('Notified task count: 0', Artisan::output());
        $this->assertNull($task->fresh()->deadline_notified_at);
        $this->assertNull($task->fresh()->reminder_claim_token);
        $this->assertSame(0, DB::table('jobs')->count());
        $this->assertSame(0, DB::table('failed_jobs')->count());

        $this->assertTrue($this->hasLogRecord('error', 'Failed to send task reminder', $user->id));
        $this->assertFalse($this->hasLogRecord('info', 'Task reminder notification sent', $user->id));
    }

    public function test_a_failure_after_queue_insert_rolls_back_claim_and_job(): void
    {
        $this->captureLogRecords();
        $this->useDatabaseQueueConnection();

        $failingUser = $this->createUserWithSubscription();
        $failingTask = $this->createDueTask($failingUser);
        $healthyUser = User::factory()->create();
        $healthyUser->updatePushSubscription('https://example.test/healthy', 'public_key', 'auth_token', 'aesgcm');
        $healthyTask = $this->createDueTask($healthyUser);

        $insertWasVisible = false;

        // JobQueued fires in enqueueUsing() after the Database Queue INSERT
        // callback returns, still inside the command's transaction. Throwing
        // here therefore proves a real insert happened before rollback.
        Event::listen(JobQueued::class, function ($event) use (&$insertWasVisible, $failingTask) {
            $taskIds = $event->job->notification->taskIds();

            if (in_array($failingTask->id, $taskIds, true)) {
                $insertWasVisible = DB::table('jobs')
                    ->where('queue', 'push-notifications')
                    ->exists();

                throw new RuntimeException('Simulated failure after queue insert.');
            }
        });

        $exitCode = Artisan::call('tasks:send-reminders');

        $this->assertSame(0, $exitCode);
        $this->assertTrue($insertWasVisible);
        $this->assertStringContainsString('Notified task count: 1', Artisan::output());

        // The failing user's claim and job were both rolled back...
        $this->assertNull($failingTask->fresh()->deadline_notified_at);
        $this->assertNull($failingTask->fresh()->reminder_claim_token);

        // ...while the healthy user's claim and job survive.
        $this->assertSame(1, DB::table('jobs')->count());
        $this->assertNotNull($healthyTask->fresh()->deadline_notified_at);
        $this->assertNotNull($healthyTask->fresh()->reminder_claim_token);

        $this->assertTrue($this->hasLogRecord('error', 'Failed to send task reminder', $failingUser->id));
        $this->assertTrue($this->hasLogRecord('info', 'Task reminder notification sent', $healthyUser->id));
        $this->assertFalse($this->hasLogRecord('info', 'Task reminder notification sent', $failingUser->id));
    }

    public function test_the_atomicity_preconditions_hold_at_runtime(): void
    {
        $this->useDatabaseQueueConnection();

        $this->assertSame('database', config('queue.default'));
        $this->assertFalse(config('queue.connections.database.after_commit'));

        $queueConnection = Queue::connection('database');
        $this->assertInstanceOf(DatabaseQueue::class, $queueConnection);
        $this->assertSame(DB::connection()->getName(), $queueConnection->getDatabase()->getName());

        $notification = new TaskReminderNotification([], 0, null);
        $this->assertNull($notification->afterCommit);
        $this->assertSame('push-notifications', $notification->viaQueues()[ReliableWebPushChannel::class] ?? null);
    }

    public function test_the_default_queue_connection_is_sync_outside_the_database_tests(): void
    {
        $this->assertSame('sync', config('queue.default'));
    }

    private function useDatabaseQueueConnection(): void
    {
        config(['queue.default' => 'database']);
    }

    private bool $workerStateFlushed = false;

    private function runQueueWorkerOnce(): void
    {
        // WorkCommand::flushState() only resets the static flag that guards
        // one-time listener registration on the current application's event
        // dispatcher; it never unregisters listeners. Flushing once per test
        // (a fresh test instance per method) lets the first worker run in
        // each test register its listeners on that test's dispatcher, while
        // later runs in the same test reuse them instead of stacking
        // duplicates. The dispatcher itself is discarded with each test's
        // application instance, so no teardown reset is needed.
        if (! $this->workerStateFlushed) {
            WorkCommand::flushState();
            $this->workerStateFlushed = true;
        }

        $exitCode = Artisan::call('queue:work', [
            'connection' => 'database',
            '--queue' => 'push-notifications',
            '--once' => true,
            '--tries' => 3,
            '--timeout' => 60,
            '--sleep' => 0,
        ]);

        $this->assertSame(0, $exitCode);
    }

    private function createUserWithSubscription(): User
    {
        $user = User::factory()->create();
        $user->updatePushSubscription('https://example.test/endpoint', 'public_key', 'auth_token', 'aesgcm');

        return $user;
    }

    private function createDueTask(User $user): Task
    {
        return Task::factory()->for($user)->create([
            'deadline' => now(),
            'status' => 'todo',
            'is_completed' => false,
            'deadline_notified_at' => null,
        ]);
    }

    private function unserializeQueuedJob(string $payload): SendQueuedNotifications
    {
        $decoded = json_decode($payload, true);
        $command = unserialize($decoded['data']['command']);

        $this->assertInstanceOf(SendQueuedNotifications::class, $command);

        return $command;
    }

    private ?TestHandler $logHandler = null;

    private function captureLogRecords(): void
    {
        $this->logHandler = new TestHandler;

        Log::getLogger()->pushHandler($this->logHandler);
    }

    private function hasLogRecord(string $level, string $message, int $userId): bool
    {
        foreach ($this->logHandler?->getRecords() ?? [] as $record) {
            if (strtolower($record->level->getName()) === strtolower($level)
                && $record->message === $message
                && ($record->context['user_id'] ?? null) === $userId) {
                return true;
            }
        }

        return false;
    }

    private function readDueCount(TaskReminderNotification $notification): int
    {
        return $this->readNotificationProperty($notification, 'dueCount');
    }

    /**
     * @return array<int, int>
     */
    private function readTaskIds(TaskReminderNotification $notification): array
    {
        return $this->readNotificationProperty($notification, 'taskIds');
    }

    private function readClaimToken(TaskReminderNotification $notification): ?string
    {
        return $this->readNotificationProperty($notification, 'claimToken');
    }

    private function readNotificationProperty(TaskReminderNotification $notification, string $name): mixed
    {
        $property = new \ReflectionProperty($notification, $name);
        $property->setAccessible(true);

        return $property->getValue($notification);
    }
}
