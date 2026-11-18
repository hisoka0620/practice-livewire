<?php

namespace App\Console\Commands;

use App\Enums\TaskStatus;
use App\Models\Task;
use App\Notifications\TaskReminderNotification;
use Illuminate\Console\Command;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Log;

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
                        // Stamp deadline_notified_at before sending to prevent double sends

                        $updated = Task::whereIn('id', $taskIds)
                            ->whereNull('deadline_notified_at') // Double-check as a safeguard
                            ->update(['deadline_notified_at' => $now]);

                        if ($updated === 0) {
                            continue;
                        }

                        $user->notify(new TaskReminderNotification($userTasks->count()));

                        $notifiedTaskCount += $userTasks->count();

                        Log::info('Task reminder notification sent', [
                            'user_id' => $user->id,
                            'due_count' => $userTasks->count(),
                        ]);
                    } catch (\Throwable $e) {
                        // Reset deadline_notified_at on failure so the task can be retried
                        Task::whereIn('id', $taskIds)
                            ->update(['deadline_notified_at' => null]);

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
