<?php

namespace App\Notifications\Channels;

use App\Enums\TaskStatus;
use App\Enums\WebPushDeliveryResult;
use App\Models\Task;
use App\Notifications\TaskReminderNotification;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Log;
use Minishlink\WebPush\Subscription;
use NotificationChannels\WebPush\PushSubscription;
use NotificationChannels\WebPush\WebPushChannel;

/**
 * Web Push delivery for task reminders with claim revalidation and
 * report aggregation.
 *
 * The package channel reports endpoint failures (HTTP errors, transport
 * errors) without throwing, so the queue worker would treat every
 * delivery as successful. This channel consumes every report, lets the
 * package report handler keep its side effects (sent/failed events and
 * expired-subscription deletion), and then settles the job-level
 * outcome (mode A):
 *
 * - at least one success: the job succeeds, even if other subscriptions
 *   failed transiently (those devices are not retried, which is the
 *   accepted trade-off against duplicate pushes to delivered devices);
 * - no success but retryable failures remain (transient, or
 *   authentication/configuration): throw so the queue retries with its
 *   configured backoff;
 * - no success and no retryable failures (expired/permanent only): the
 *   job succeeds terminally.
 *
 * Before sending, a claimed notification's tasks are revalidated
 * against the database (claim token still owned, not completed, deadline
 * not yet passed). Stale tasks are excluded individually instead of
 * sending a notice for a claim that is no longer ours. The check and
 * the external send cannot be atomic, so a task changed in between can
 * still be included; pushes already in flight cannot be recalled.
 */
class ReliableWebPushChannel extends WebPushChannel
{
    /**
     * Send the given notification.
     *
     * @throws TransientWebPushDeliveryException When every subscription failed retryably.
     */
    public function send(mixed $notifiable, Notification $notification): void
    {
        $notification = $this->revalidateClaim($notification);

        if ($notification === null) {
            return;
        }

        if (! $notification instanceof TaskReminderNotification) {
            // Generic notifications keep the package behaviour; aggregation
            // and revalidation only apply to claimed task reminders.
            parent::send($notifiable, $notification);

            return;
        }

        /** @var Collection<int, PushSubscription> $subscriptions */
        $subscriptions = $notifiable->routeNotificationFor('WebPush', $notification);

        if ($subscriptions->isEmpty()) {
            return;
        }

        $message = $notification->toWebPush($notifiable, $notification);
        $payload = json_encode($message->toArray());
        $options = $message->getOptions();

        /** @var PushSubscription $subscription */
        foreach ($subscriptions as $subscription) {
            $this->webPush->queueNotification(new Subscription(
                $subscription->endpoint,
                $subscription->public_key,
                $subscription->auth_token,
                $subscription->content_encoding
            ), $payload, $options);
        }

        /** @var array<int, array{result: WebPushDeliveryResult, status: int|null, subscription_id: int|string|null}> $results */
        $results = [];

        foreach ($this->webPush->flush() as $report) {
            /** @var PushSubscription|null $subscription */
            $subscription = $this->findSubscription($subscriptions, $report);

            $results[] = [
                'result' => WebPushReportClassifier::classify($report),
                'status' => $report->getResponse()?->getStatusCode(),
                'subscription_id' => $subscription?->id,
            ];

            if (filled($subscription)) {
                try {
                    $this->reportHandler->handleReport($report, $subscription, $message);
                } catch (\Throwable $handlerException) {
                    // A handler failure (e.g. expired-subscription deletion)
                    // must not abort aggregation for the remaining reports.
                    // The classification above already recorded this result.
                    Log::error('Web Push report handling failed', [
                        'classification' => $results[array_key_last($results)]['result']->value,
                        'status' => $results[array_key_last($results)]['status'],
                        'subscription_id' => $subscription->id,
                        'exception_class' => $handlerException::class,
                    ]);
                }
            }
        }

        $this->settle($results, $notification);
    }

    /**
     * Return the notification to send, narrowed to still-valid claimed
     * tasks, or null when no claimed task is valid any more.
     */
    private function revalidateClaim(Notification $notification): ?Notification
    {
        if (! $notification instanceof TaskReminderNotification) {
            return $notification;
        }

        $taskIds = $notification->taskIds();
        $claimToken = $notification->claimToken();

        if ($claimToken === null || $taskIds === []) {
            return $notification;
        }

        $now = Carbon::now();

        $claimedTasks = Task::whereIn('id', $taskIds)
            ->where('reminder_claim_token', $claimToken)
            ->whereNotNull('deadline_notified_at')
            ->get();

        $validTasks = $claimedTasks->filter(function (Task $task) use ($now) {
            if ($task->status === TaskStatus::Done || $task->deadline === null) {
                return false;
            }

            $effectiveDeadline = $task->is_all_day
                ? $task->deadline->copy()->endOfDay()
                : $task->deadline;

            return $effectiveDeadline->gte($now);
        });

        // Release this job's claim on tasks that are no longer valid (for
        // example completed in the meantime), so a later state change such
        // as un-completing can be claimed again by a future sweep. The
        // token condition keeps newer claims untouched.
        $invalidTaskIds = $claimedTasks->diff($validTasks)->pluck('id');

        if ($invalidTaskIds->isNotEmpty()) {
            Task::whereIn('id', $invalidTaskIds)
                ->where('reminder_claim_token', $claimToken)
                ->update([
                    'deadline_notified_at' => null,
                    'reminder_claim_token' => null,
                ]);
        }

        $validTaskCount = $validTasks->count();

        if ($validTaskCount === 0) {
            return null;
        }

        return $validTaskCount === count($taskIds)
            ? $notification
            : $notification->withDueCount($validTaskCount);
    }

    /**
     * Log the aggregated outcome and throw when the job must be retried.
     *
     * Authentication/configuration failures (401/403) are logged at error
     * level and treated as retryable at job level: they almost always
     * mean a server-side VAPID problem affecting every subscription, so
     * they are never a reason to delete a subscription. Retrying cannot
     * fix the configuration by itself, but the final failure's claim
     * rollback plus the hourly scheduler re-claim gives a bounded,
     * self-healing loop inside the deadline window.
     *
     * @param  array<int, array{result: WebPushDeliveryResult, status: int|null, subscription_id: int|string|null}>  $results
     *
     * @throws TransientWebPushDeliveryException
     */
    private function settle(array $results, Notification $notification): void
    {
        $taskIds = $notification instanceof TaskReminderNotification
            ? $notification->taskIds()
            : [];

        $counts = [];
        $statusesByResult = [];
        $subscriptionIdsByResult = [];

        foreach ($results as $result) {
            $key = $result['result']->value;
            $counts[$key] = ($counts[$key] ?? 0) + 1;

            if ($result['status'] !== null) {
                $statusesByResult[$key][] = $result['status'];
            }

            if ($result['subscription_id'] !== null) {
                $subscriptionIdsByResult[$key][] = $result['subscription_id'];
            }
        }

        $successCount = $counts[WebPushDeliveryResult::Success->value] ?? 0;
        $transientCount = $counts[WebPushDeliveryResult::Transient->value] ?? 0;
        $authCount = $counts[WebPushDeliveryResult::AuthenticationConfiguration->value] ?? 0;

        if ($authCount > 0) {
            Log::error('Web Push authentication/configuration failure', [
                'classification' => WebPushDeliveryResult::AuthenticationConfiguration->value,
                'statuses' => $statusesByResult[WebPushDeliveryResult::AuthenticationConfiguration->value] ?? [],
                'subscription_ids' => $subscriptionIdsByResult[WebPushDeliveryResult::AuthenticationConfiguration->value] ?? [],
                'task_ids' => $taskIds,
            ]);
        }

        if (($counts[WebPushDeliveryResult::Permanent->value] ?? 0) > 0) {
            Log::warning('Web Push permanent delivery failure', [
                'classification' => WebPushDeliveryResult::Permanent->value,
                'statuses' => $statusesByResult[WebPushDeliveryResult::Permanent->value] ?? [],
                'subscription_ids' => $subscriptionIdsByResult[WebPushDeliveryResult::Permanent->value] ?? [],
                'task_ids' => $taskIds,
            ]);
        }

        if ($successCount > 0) {
            if ($transientCount > 0) {
                Log::warning('Web Push partial delivery failure', [
                    'classification' => WebPushDeliveryResult::Transient->value,
                    'statuses' => $statusesByResult[WebPushDeliveryResult::Transient->value] ?? [],
                    'subscription_ids' => $subscriptionIdsByResult[WebPushDeliveryResult::Transient->value] ?? [],
                    'task_ids' => $taskIds,
                ]);
            }

            return;
        }

        if ($transientCount > 0 || $authCount > 0) {
            Log::warning('Web Push delivery failed; queue will retry', [
                'counts' => $counts,
                'task_ids' => $taskIds,
            ]);

            throw new TransientWebPushDeliveryException(
                'All Web Push deliveries failed with retryable errors.'
            );
        }
    }
}
