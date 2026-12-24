<?php

namespace App\Console\Commands;

use App\Enums\TaskStatus;
use App\Models\Task;
use App\Notifications\TaskReminderNotification;
use Illuminate\Console\Command;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class SendTaskReminders extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'tasks:send-reminders';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Send webpush reminders to users who have tasks that are due or due soon.';

    /**
     * Execute the console command.
     */
    public function handle(): int
    {
        $now = Carbon::now();
        $deadlineThreshold = $now->copy()->addDay(); // due within 24 hours
        // All-day deadlines are treated as the end of their day (requirements
        // §7): a day D is due when D 23:59:59 falls in the window, which is
        // equivalent to D 00:00 falling within [now - 24h, now].
        $allDayWindowStart = $now->copy()->subDay()->addSecond();
        $allDayWindowEnd = $now->copy()->addSecond();
        $notifiedTaskCount = 0;

        // Fetch tasks that are not completed, have a deadline, and are due
        // within the next 24 hours (all-day tasks: whose day ends in the
        // window). Overdue tasks are never notified.
        Task::where('status', '!=', TaskStatus::Done->value)
            ->whereNotNull('deadline')
            ->whereNull('deadline_notified_at')
            ->where(function ($query) use ($now, $deadlineThreshold, $allDayWindowStart, $allDayWindowEnd) {
                $query
                    ->where(function ($query) use ($now, $deadlineThreshold) {
                        $query->where('is_all_day', false)
                            ->where('deadline', '>=', $now)
                            ->where('deadline', '<', $deadlineThreshold);
                    })
                    ->orWhere(function ($query) use ($allDayWindowStart, $allDayWindowEnd) {
                        $query->where('is_all_day', true)
                            ->where('deadline', '>=', $allDayWindowStart)
                            ->where('deadline', '<=', $allDayWindowEnd);
                    });
            })
            ->with(['user.pushSubscriptions'])
            ->chunkById(100, function ($tasks) use ($now, &$notifiedTaskCount) {
                $grouped = $tasks->groupBy('user_id');

                foreach ($grouped as $userId => $userTasks) {
                    $user = $userTasks->first()->user;

                    if (! $user || $user->pushSubscriptions->isEmpty()) {
                        continue;
                    }

                    $taskIds = $userTasks->pluck('id');

                    try {
                        // Claim and queue insert commit or roll back together
                        // (database queue on the default connection with
                        // after_commit=false). The token records this
                        // notification's ownership so a later final failure
                        // can release only its own claim.
                        $claimedCount = DB::transaction(function () use ($now, $taskIds, $user) {
                            $claimToken = (string) Str::uuid();

                            $updated = Task::whereIn('id', $taskIds)
                                ->whereNull('deadline_notified_at') // Double-check as a safeguard
                                ->update([
                                    'deadline_notified_at' => $now,
                                    'reminder_claim_token' => $claimToken,
                                ]);

                            if ($updated === 0) {
                                return 0;
                            }

                            $claimedTaskIds = Task::whereIn('id', $taskIds)
                                ->where('reminder_claim_token', $claimToken)
                                ->pluck('id');

                            if ($claimedTaskIds->isEmpty()) {
                                return 0;
                            }

                            $user->notify(new TaskReminderNotification(
                                $claimedTaskIds->all(),
                                $claimedTaskIds->count(),
                                $claimToken,
                            ));

                            return $claimedTaskIds->count();
                        });

                        if ($claimedCount > 0) {
                            $notifiedTaskCount += $claimedCount;

                            Log::info('Task reminder notification sent', [
                                'user_id' => $user->id,
                                'due_count' => $claimedCount,
                            ]);
                        }
                    } catch (\Throwable $e) {
                        // The transaction has already rolled back (or its
                        // outcome is unknown when the connection was lost
                        // during commit). Never clear the claim here: a
                        // committed job may still exist, and clearing would
                        // let the next sweep claim the task again while the
                        // committed job is in flight.
                        Log::error('Failed to send task reminder', [
                            'user_id' => $userId,
                            'task_ids' => $taskIds->toArray(),
                            'error' => $e->getMessage(),
                        ]);
                    }
                }
            });

        $this->info("Task reminders dispatched. (Notified task count: {$notifiedTaskCount}).");

        return self::SUCCESS;
    }
}
