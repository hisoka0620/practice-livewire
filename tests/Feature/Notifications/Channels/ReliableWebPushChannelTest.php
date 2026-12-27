<?php

namespace Tests\Feature\Notifications\Channels;

use App\Application\Tasks\TaskActions;
use App\Console\Commands\SendTaskReminders;
use App\Enums\WebPushDeliveryResult;
use App\Models\Task;
use App\Models\User;
use App\Notifications\Channels\ReliableWebPushChannel;
use App\Notifications\Channels\TransientWebPushDeliveryException;
use App\Notifications\TaskReminderNotification;
use GuzzleHttp\Psr7\Request;
use GuzzleHttp\Psr7\Response;
use Illuminate\Contracts\Events\Dispatcher;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Notifications\ChannelManager;
use Illuminate\Queue\Console\WorkCommand;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Minishlink\WebPush\MessageSentReport;
use Minishlink\WebPush\VAPID;
use Minishlink\WebPush\WebPush;
use Mockery;
use NotificationChannels\WebPush\PushSubscription;
use NotificationChannels\WebPush\ReportHandler;
use NotificationChannels\WebPush\ReportHandlerInterface;
use NotificationChannels\WebPush\WebPushChannel;
use Tests\TestCase;

/**
 * Covers the reliable channel on its own (report aggregation and
 * claim revalidation), with the minishlink transport mocked so no
 * network traffic occurs.
 */
class ReliableWebPushChannelTest extends TestCase
{
    use RefreshDatabase;

    private bool $workerStateFlushed = false;

    protected function setUp(): void
    {
        parent::setUp();

        $this->travelTo(Carbon::parse('2026-01-15 12:00:00'));
    }

    public function test_it_succeeds_when_every_subscription_succeeds(): void
    {
        [$user, $subscriptions] = $this->userWithSubscriptions(2);
        $notification = $this->notificationForClaimedTasks($user, 1);

        $channel = $this->channelReplyingWith([
            $this->report($subscriptions[0]->endpoint, 201, true),
            $this->report($subscriptions[1]->endpoint, 201, true),
        ]);

        $channel->send($user, $notification);

        $this->assertSame(2, DB::table('push_subscriptions')->count());
    }

    public function test_it_throws_for_retry_when_every_subscription_fails_transiently(): void
    {
        [$user, $subscriptions] = $this->userWithSubscriptions(2);
        $notification = $this->notificationForClaimedTasks($user, 1);

        $channel = $this->channelReplyingWith([
            $this->report($subscriptions[0]->endpoint, 429),
            $this->report($subscriptions[1]->endpoint, null, false, 'Connection refused'),
        ]);

        try {
            $channel->send($user, $notification);
            $this->fail('Expected TransientWebPushDeliveryException.');
        } catch (TransientWebPushDeliveryException) {
            $this->assertSame(2, DB::table('push_subscriptions')->count());
        }
    }

    public function test_it_succeeds_on_partial_success_without_retrying(): void
    {
        [$user, $subscriptions] = $this->userWithSubscriptions(2);
        $notification = $this->notificationForClaimedTasks($user, 1);

        $channel = $this->channelReplyingWith([
            $this->report($subscriptions[0]->endpoint, 201, true),
            $this->report($subscriptions[1]->endpoint, 500),
        ]);

        $channel->send($user, $notification);

        $this->assertSame(2, DB::table('push_subscriptions')->count());
    }

    public function test_it_keeps_successful_subscriptions_when_another_expires(): void
    {
        [$user, $subscriptions] = $this->userWithSubscriptions(2);
        $notification = $this->notificationForClaimedTasks($user, 1);

        $channel = $this->channelReplyingWith([
            $this->report($subscriptions[0]->endpoint, 201, true),
            $this->report($subscriptions[1]->endpoint, 410),
        ]);

        $channel->send($user, $notification);

        $this->assertTrue($subscriptions[0]->fresh() !== null);
        $this->assertNull($subscriptions[1]->fresh());
    }

    public function test_it_succeeds_terminally_when_every_subscription_expired(): void
    {
        [$user, $subscriptions] = $this->userWithSubscriptions(2);
        $notification = $this->notificationForClaimedTasks($user, 1);

        $channel = $this->channelReplyingWith([
            $this->report($subscriptions[0]->endpoint, 410),
            $this->report($subscriptions[1]->endpoint, 404),
        ]);

        $channel->send($user, $notification);

        $this->assertSame(0, DB::table('push_subscriptions')->count());
    }

    public function test_it_succeeds_terminally_when_every_subscription_fails_permanently(): void
    {
        [$user, $subscriptions] = $this->userWithSubscriptions(2);
        $notification = $this->notificationForClaimedTasks($user, 1);

        $channel = $this->channelReplyingWith([
            $this->report($subscriptions[0]->endpoint, 400),
            $this->report($subscriptions[1]->endpoint, 422),
        ]);

        $channel->send($user, $notification);

        $this->assertSame(2, DB::table('push_subscriptions')->count());
    }

    public function test_it_throws_for_retry_when_expired_and_transient_mix_without_success(): void
    {
        [$user, $subscriptions] = $this->userWithSubscriptions(2);
        $notification = $this->notificationForClaimedTasks($user, 1);

        $channel = $this->channelReplyingWith([
            $this->report($subscriptions[0]->endpoint, 410),
            $this->report($subscriptions[1]->endpoint, 503),
        ]);

        try {
            $channel->send($user, $notification);
            $this->fail('Expected TransientWebPushDeliveryException.');
        } catch (TransientWebPushDeliveryException) {
            $this->assertNull($subscriptions[0]->fresh());
            $this->assertNotNull($subscriptions[1]->fresh());
        }
    }

    public function test_it_throws_for_retry_when_permanent_and_transient_mix_without_success(): void
    {
        [$user, $subscriptions] = $this->userWithSubscriptions(2);
        $notification = $this->notificationForClaimedTasks($user, 1);

        $channel = $this->channelReplyingWith([
            $this->report($subscriptions[0]->endpoint, 400),
            $this->report($subscriptions[1]->endpoint, 500),
        ]);

        $this->expectException(TransientWebPushDeliveryException::class);

        $channel->send($user, $notification);
    }

    public function test_it_retries_and_logs_authentication_failures_without_deleting_subscriptions(): void
    {
        Log::spy();

        [$user, $subscriptions] = $this->userWithSubscriptions(2);
        $notification = $this->notificationForClaimedTasks($user, 1);

        $channel = $this->channelReplyingWith([
            $this->report($subscriptions[0]->endpoint, 401),
            $this->report($subscriptions[1]->endpoint, 403),
        ]);

        try {
            $channel->send($user, $notification);
            $this->fail('Expected TransientWebPushDeliveryException.');
        } catch (TransientWebPushDeliveryException) {
            $this->assertSame(2, DB::table('push_subscriptions')->count());
        }

        Log::shouldHaveReceived('error')
            ->with(
                'Web Push authentication/configuration failure',
                Mockery::on(function (array $context) {
                    $encoded = json_encode($context);

                    return $context['classification'] === WebPushDeliveryResult::AuthenticationConfiguration->value
                        && $context['statuses'] === [401, 403]
                        && ! str_contains($encoded, 'example.test');
                }),
            )
            ->atLeast()
            ->once();
    }

    public function test_it_succeeds_and_logs_when_authentication_failure_mixes_with_success(): void
    {
        Log::spy();

        [$user, $subscriptions] = $this->userWithSubscriptions(2);
        $notification = $this->notificationForClaimedTasks($user, 1);

        $channel = $this->channelReplyingWith([
            $this->report($subscriptions[0]->endpoint, 201, true),
            $this->report($subscriptions[1]->endpoint, 403),
        ]);

        $channel->send($user, $notification);

        $this->assertSame(2, DB::table('push_subscriptions')->count());
        Log::shouldHaveReceived('error')
            ->with('Web Push authentication/configuration failure', Mockery::any())
            ->atLeast()
            ->once();
    }

    public function test_it_does_not_send_when_the_claim_token_no_longer_matches(): void
    {
        [$user] = $this->userWithSubscriptions(1);
        $task = $this->claimedTask($user, 'current-token');
        $notification = new TaskReminderNotification([$task->id], 1, 'stale-token');

        $this->channelExpectingNoSend()->send($user, $notification);

        $this->assertSame('current-token', $task->fresh()->reminder_claim_token);
        $this->assertNotNull($task->fresh()->deadline_notified_at);
    }

    public function test_it_does_not_send_for_a_deleted_task(): void
    {
        [$user] = $this->userWithSubscriptions(1);
        $notification = new TaskReminderNotification([999999], 1, 'some-token');

        $this->channelExpectingNoSend()->send($user, $notification);
    }

    public function test_it_does_not_send_for_a_completed_task(): void
    {
        [$user] = $this->userWithSubscriptions(1);
        $task = $this->claimedTask($user, 'claim-token', ['status' => 'done', 'completed_at' => now()]);
        $notification = new TaskReminderNotification([$task->id], 1, 'claim-token');

        $this->channelExpectingNoSend()->send($user, $notification);

        // The stale claim is released (token-scoped), so un-completing the
        // task later makes it claimable by a future sweep again.
        $this->assertNull($task->fresh()->deadline_notified_at);
        $this->assertNull($task->fresh()->reminder_claim_token);
    }

    public function test_it_does_not_send_after_the_deadline_changed_and_claim_was_reset(): void
    {
        [$user] = $this->userWithSubscriptions(1);
        $task = $this->claimedTask($user, 'claim-token');
        $notification = new TaskReminderNotification([$task->id], 1, 'claim-token');

        app(TaskActions::class)->updateDeadline($user, $task->id, now()->addDays(2));

        $this->channelExpectingNoSend()->send($user, $notification);
    }

    public function test_it_does_not_send_when_the_deadline_has_already_passed(): void
    {
        [$user] = $this->userWithSubscriptions(1);
        $task = $this->claimedTask($user, 'claim-token', ['deadline' => now()->subHour()]);
        $notification = new TaskReminderNotification([$task->id], 1, 'claim-token');

        $this->channelExpectingNoSend()->send($user, $notification);

        $this->assertNull($task->fresh()->deadline_notified_at);
        $this->assertNull($task->fresh()->reminder_claim_token);
    }

    public function test_it_sends_only_valid_tasks_with_a_corrected_due_count(): void
    {
        [$user, $subscriptions] = $this->userWithSubscriptions(1);
        $validTask = $this->claimedTask($user, 'claim-token');
        $completedTask = $this->claimedTask($user, 'claim-token', ['status' => 'done', 'completed_at' => now()]);
        $otherTokenTask = $this->claimedTask($user, 'other-token');

        $notification = new TaskReminderNotification(
            [$validTask->id, $completedTask->id, $otherTokenTask->id],
            3,
            'claim-token',
        );

        $capturedPayloads = [];
        $webPush = Mockery::mock(WebPush::class);
        $webPush->shouldReceive('queueNotification')
            ->atLeast()
            ->once()
            ->andReturnUsing(function ($subscription, $payload) use (&$capturedPayloads) {
                $capturedPayloads[] = $payload;
            });
        $webPush->shouldReceive('flush')->andReturn($this->reportGenerator([
            $this->report($subscriptions[0]->endpoint, 201, true),
        ]));

        $channel = new ReliableWebPushChannel($webPush, new ReportHandler(app(Dispatcher::class)));
        $channel->send($user, $notification);

        $this->assertCount(1, $capturedPayloads);
        $this->assertSame(1, json_decode($capturedPayloads[0], true)['data']['due_count']);

        // The completed task's matching claim is released; the task claimed
        // under a different token is untouched.
        $this->assertNull($completedTask->fresh()->deadline_notified_at);
        $this->assertNull($completedTask->fresh()->reminder_claim_token);
        $this->assertSame('other-token', $otherTokenTask->fresh()->reminder_claim_token);
        $this->assertSame('claim-token', $validTask->fresh()->reminder_claim_token);
    }

    public function test_a_report_handler_failure_does_not_abort_aggregation(): void
    {
        [$user, $subscriptions] = $this->userWithSubscriptions(2);
        $notification = $this->notificationForClaimedTasks($user, 1);

        $handlerCalls = 0;
        $handler = Mockery::mock(ReportHandlerInterface::class);
        $handler->shouldReceive('handleReport')
            ->times(2)
            ->andReturnUsing(function () use (&$handlerCalls) {
                $handlerCalls++;

                if ($handlerCalls === 1) {
                    throw new \RuntimeException('Simulated report handler failure.');
                }
            });

        $webPush = Mockery::mock(WebPush::class);
        $webPush->shouldReceive('queueNotification')->times(2)->andReturnNull();
        $webPush->shouldReceive('flush')->andReturn($this->reportGenerator([
            $this->report($subscriptions[0]->endpoint, 201, true),
            $this->report($subscriptions[1]->endpoint, 500),
        ]));

        $channel = new ReliableWebPushChannel($webPush, $handler);

        // One success still settles the job successfully despite the first
        // handler failure, and both reports were processed.
        $channel->send($user, $notification);

        $this->assertSame(2, $handlerCalls);
    }

    public function test_a_legacy_payload_without_claim_properties_does_not_error(): void
    {
        // Simulate a job payload serialized before taskIds/claimToken
        // existed: construct without the constructor and set only dueCount.
        $reflection = new \ReflectionClass(TaskReminderNotification::class);
        $notification = $reflection->newInstanceWithoutConstructor();
        $dueCountProperty = $reflection->getProperty('dueCount');
        $dueCountProperty->setValue($notification, 1);

        $this->assertSame([], $notification->taskIds());
        $this->assertNull($notification->claimToken());

        $notification->failed(new \RuntimeException('Simulated final failure.'));

        $this->assertInstanceOf(TaskReminderNotification::class, $notification);
    }

    public function test_a_transient_http_failure_is_retried_by_the_queue_and_then_succeeds(): void
    {
        config(['queue.default' => 'database']);

        $user = User::factory()->create();
        $subscription = $user->updatePushSubscription('https://example.test/endpoint', 'public_key', 'auth_token', 'aesgcm');
        $task = Task::factory()->for($user)->create([
            'deadline' => now()->addHour(),
            'status' => 'todo',
            'is_completed' => false,
            'deadline_notified_at' => null,
        ]);

        $this->artisan('tasks:send-reminders')->assertExitCode(0);
        $this->assertSame(1, DB::table('jobs')->count());
        $claimToken = $task->fresh()->reminder_claim_token;
        $this->assertNotNull($claimToken);

        // One bound channel whose transport fails transiently on the first
        // attempt and succeeds on the retry. (Rebinding a new channel
        // instance mid-test would not take effect because the notification
        // manager caches its driver.)
        $webPush = Mockery::mock(WebPush::class);
        $webPush->shouldReceive('queueNotification')->times(2)->andReturnNull();
        $flushCalls = 0;
        $webPush->shouldReceive('flush')->andReturnUsing(function () use (&$flushCalls, $subscription) {
            $flushCalls++;

            return $this->reportGenerator([
                $flushCalls === 1
                    ? $this->report($subscription->endpoint, 503)
                    : $this->report($subscription->endpoint, 201, true),
            ]);
        });
        $this->app->instance(
            ReliableWebPushChannel::class,
            new ReliableWebPushChannel($webPush, new ReportHandler(app(Dispatcher::class))),
        );

        $this->runQueueWorkerOnce();

        $job = DB::table('jobs')->sole();
        $this->assertSame(1, (int) $job->attempts);
        $this->assertSame(now()->getTimestamp() + 60, (int) $job->available_at);
        $this->assertSame($claimToken, $task->fresh()->reminder_claim_token);

        $this->travelTo(now()->addSeconds(61));
        $this->runQueueWorkerOnce();

        $this->assertSame(0, DB::table('jobs')->count());
        $this->assertSame(0, DB::table('failed_jobs')->count());
        $this->assertSame($claimToken, $task->fresh()->reminder_claim_token);
    }

    public function test_the_container_resolves_the_reliable_channel_with_its_dependencies(): void
    {
        // Ephemeral VAPID keys generated in-process: resolution must not
        // need real credentials or any network access.
        $keys = VAPID::createVapidKeys();
        config([
            'webpush.vapid.public_key' => $keys['publicKey'],
            'webpush.vapid.private_key' => $keys['privateKey'],
            'webpush.vapid.subject' => 'https://example.test',
        ]);

        $manager = app(ChannelManager::class);

        $channel = $manager->driver(ReliableWebPushChannel::class);
        $this->assertInstanceOf(ReliableWebPushChannel::class, $channel);

        $reflection = new \ReflectionClass($channel);
        $webPushProperty = $reflection->getProperty('webPush');
        $this->assertInstanceOf(WebPush::class, $webPushProperty->getValue($channel));

        $handlerProperty = $reflection->getProperty('reportHandler');
        $this->assertInstanceOf(ReportHandlerInterface::class, $handlerProperty->getValue($channel));

        // The package channel keeps resolving to the package implementation;
        // the contextual bindings do not clash.
        $packageChannel = $manager->driver(WebPushChannel::class);
        $this->assertInstanceOf(WebPushChannel::class, $packageChannel);
        $this->assertNotInstanceOf(ReliableWebPushChannel::class, $packageChannel);

        // The notification routes to the reliable channel on its queue.
        $notification = app(TaskReminderNotification::class);
        $this->assertSame([ReliableWebPushChannel::class], $notification->via($this->createMock(User::class)));
        $this->assertSame(
            'push-notifications',
            $notification->viaQueues()[ReliableWebPushChannel::class] ?? null,
        );
    }

    public function test_it_throws_when_vapid_keys_are_not_configured(): void
    {
        config([
            'webpush.vapid.public_key' => null,
            'webpush.vapid.private_key' => null,
            'webpush.vapid.subject' => null,
        ]);

        $this->expectException(\ErrorException::class);
        $this->expectExceptionMessage('You must provide a public key');

        app(ReliableWebPushChannel::class);
    }

    public function test_the_container_resolves_the_reminder_command_and_notification(): void
    {
        $this->assertInstanceOf(SendTaskReminders::class, app(SendTaskReminders::class));

        $notification = app(TaskReminderNotification::class);
        $this->assertInstanceOf(TaskReminderNotification::class, $notification);
        $this->assertSame(3, $notification->tries);
        $this->assertSame([60, 300], $notification->backoff());
    }

    /**
     * @return array{0: User, 1: array<int, PushSubscription>}
     */
    private function userWithSubscriptions(int $count): array
    {
        $user = User::factory()->create();
        $subscriptions = [];

        for ($i = 0; $i < $count; $i++) {
            $subscriptions[] = $user->updatePushSubscription(
                "https://example.test/sub-{$i}",
                'public_key',
                'auth_token',
                'aesgcm',
            );
        }

        return [$user, $subscriptions];
    }

    private function claimedTask(User $user, string $token, array $overrides = []): Task
    {
        $task = Task::factory()->for($user)->create(array_merge([
            'deadline' => now()->addHour(),
            'status' => 'todo',
            'is_completed' => false,
            'deadline_notified_at' => null,
        ], $overrides));

        // Re-apply overrides after creation so status/completed_at win over
        // the virtual is_completed setter applied during factory creation.
        $task->forceFill($overrides)->save();

        $task->forceFill([
            'deadline_notified_at' => $overrides['deadline_notified_at'] ?? now(),
            'reminder_claim_token' => $token,
        ])->save();

        return $task->refresh();
    }

    private function notificationForClaimedTasks(User $user, int $count): TaskReminderNotification
    {
        $taskIds = [];

        for ($i = 0; $i < $count; $i++) {
            $taskIds[] = $this->claimedTask($user, 'claim-token')->id;
        }

        return new TaskReminderNotification($taskIds, $count, 'claim-token');
    }

    /**
     * @param  array<int, MessageSentReport>  $reports
     */
    private function channelReplyingWith(array $reports): ReliableWebPushChannel
    {
        $webPush = Mockery::mock(WebPush::class);
        $webPush->shouldReceive('queueNotification')->times(count($reports))->andReturnNull();
        $webPush->shouldReceive('flush')->andReturn($this->reportGenerator($reports));

        return new ReliableWebPushChannel($webPush, new ReportHandler(app(Dispatcher::class)));
    }

    private function channelExpectingNoSend(): ReliableWebPushChannel
    {
        $webPush = Mockery::mock(WebPush::class);
        $webPush->shouldNotReceive('queueNotification');
        $webPush->shouldNotReceive('flush');

        return new ReliableWebPushChannel($webPush, new ReportHandler(app(Dispatcher::class)));
    }

    /**
     * @param  array<int, MessageSentReport>  $reports
     */
    private function bindChannelReplyingWith(array $reports): void
    {
        $this->app->instance(ReliableWebPushChannel::class, $this->channelReplyingWith($reports));
    }

    private function runQueueWorkerOnce(): void
    {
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

    private function report(string $endpoint, ?int $status, bool $success = false, string $reason = ''): MessageSentReport
    {
        $request = new Request('POST', $endpoint);

        if ($status === null) {
            return new MessageSentReport($request, null, false, $reason !== '' ? $reason : 'Connection refused');
        }

        return new MessageSentReport(
            $request,
            new Response($status),
            $success,
            $success ? 'OK' : ($reason !== '' ? $reason : 'HTTP '.$status),
        );
    }

    /**
     * @param  array<int, MessageSentReport>  $reports
     */
    private function reportGenerator(array $reports): \Generator
    {
        yield from $reports;
    }
}
