<?php

namespace App\Notifications;

use App\Models\Task;
use App\Notifications\Channels\ReliableWebPushChannel;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Facades\Log;
use NotificationChannels\WebPush\WebPushMessage;
use Throwable;

class TaskReminderNotification extends Notification implements ShouldQueue
{
    use Queueable;

    /**
     * The number of times the notification may be attempted.
     *
     * @var int
     */
    public $tries = 3;

    /**
     * IDs of the tasks claimed by this notification.
     *
     * @var array<int, int>
     */
    protected array $taskIds;

    protected int $dueCount;

    /**
     * Token identifying this notification's claim on the tasks. A terminal
     * failure may only release tasks whose current token still matches it.
     */
    protected ?string $claimToken;

    /**
     * Create a new notification instance.
     *
     * @param  array<int, int>  $taskIds
     */
    public function __construct(array $taskIds = [], int $dueCount = 0, ?string $claimToken = null)
    {
        $this->taskIds = $taskIds;
        $this->dueCount = $dueCount;
        $this->claimToken = $claimToken;
    }

    /**
     * IDs of the tasks claimed by this notification.
     *
     * @return array<int, int>
     */
    public function taskIds(): array
    {
        return $this->taskIds;
    }

    public function claimToken(): ?string
    {
        return $this->claimToken;
    }

    /**
     * Return a copy carrying a corrected task count, for use after
     * send-time revalidation narrows the claimed tasks.
     */
    public function withDueCount(int $dueCount): static
    {
        $clone = clone $this;
        $clone->dueCount = $dueCount;

        return $clone;
    }

    /**
     * Release this notification's claim after the final queue attempt failed.
     *
     * Only tasks still carrying this notification's claim token are reset, so
     * a stale job can never clear a newer job's claim on the same task. A
     * rollback failure is logged but never rethrown into queue failure
     * handling.
     */
    public function failed(?Throwable $exception): void
    {
        if ($this->claimToken === null || $this->taskIds === []) {
            return;
        }

        try {
            $released = Task::whereIn('id', $this->taskIds)
                ->where('reminder_claim_token', $this->claimToken)
                ->update([
                    'deadline_notified_at' => null,
                    'reminder_claim_token' => null,
                ]);

            if ($released > 0) {
                Log::warning('Task reminder claim released after final failure', [
                    'task_ids' => $this->taskIds,
                    'error' => $exception?->getMessage(),
                ]);
            }
        } catch (Throwable $rollbackException) {
            Log::error('Failed to release task reminder claim', [
                'task_ids' => $this->taskIds,
                'error' => $rollbackException->getMessage(),
            ]);
        }
    }

    /**
     * Get the notification's delivery channels.
     *
     * @return array<int, string>
     */
    public function via(object $notifiable): array
    {
        return [ReliableWebPushChannel::class];
    }

    /**
     * Calculate the number of seconds to wait before retrying the notification.
     */
    public function backoff(): array
    {
        return [60, 300, 900]; // 1 minute, 5 minutes, 15 minutes
    }

    /**
     * Determine which queues should be used for each notification channel.
     *
     * @return array<string, string>
     */
    public function viaQueues(): array
    {
        return [
            ReliableWebPushChannel::class => 'push-notifications',
        ];
    }

    public function toWebPush(object $notifiable, object $notification): WebPushMessage
    {
        $body = $this->dueCount > 0
            ? "You have {$this->dueCount} task(s) that are due or due soon. Don't forget to complete them!"
            : "You have tasks that are due soon. Don't forget to complete them!";

        return (new WebPushMessage)
            ->title('Task Reminder')
            ->icon('/favicon.ico')
            ->body($body)
            ->action('View Tasks', 'view_tasks')
            ->data(['url' => url('/tasks'), 'due_count' => $this->dueCount])
            ->options(['TTL' => 86400]); // 24 hours in seconds
    }
}
