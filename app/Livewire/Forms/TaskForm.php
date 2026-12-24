<?php

namespace App\Livewire\Forms;

use App\Enums\TaskStatus;
use App\Models\Task;
use App\Models\User;
use Illuminate\Support\Carbon;
use Livewire\Attributes\Validate;
use Livewire\Form;

class TaskForm extends Form
{
    public ?Task $task;

    #[Validate('required|string|max:100|regex:/[^\s　]/u')]
    public $title;

    #[Validate('string|max:255|nullable')]
    public $description;

    #[Validate('required|in:low,medium,high')]
    public string $priority = 'medium';

    #[Validate('required|in:todo,in_progress,done')]
    public string $status = 'todo';

    #[Validate('boolean')]
    public bool $allDay = false;

    /**
     * A timed deadline is a UTC ISO instant; an all-day deadline is a date
     * only (Y-m-d), as defined in requirements §6.3. The format rule lives in
     * rules() because it depends on the all-day flag.
     */
    #[Validate]
    public ?string $deadline = null;

    private const TASK_FIELDS = ['title', 'description', 'priority', 'status', 'deadline', 'allDay'];

    /**
     * @return array<string, string>
     */
    protected function rules(): array
    {
        return [
            'deadline' => $this->allDay
                ? 'required|date_format:Y-m-d'
                : 'nullable|date_format:Y-m-d\TH:i:s.v\Z',
        ];
    }

    public function setTask(Task $task): void
    {
        $this->task = $task;
        $this->title = $task->title;
        $this->priority = $task->priority;
        $this->status = $task->status->value;
        $this->description = $task->description;
        $this->allDay = $task->is_all_day;
        // An all-day deadline is edited as a date only (§6.3).
        $this->deadline = $task->is_all_day
            ? $task->deadline?->format('Y-m-d')
            : $task->deadline?->utc()->format('Y-m-d\TH:i:s.v\Z');
    }

    public function setDeadlineDate(string $prefillDeadline): void
    {
        $this->deadline = $prefillDeadline;
    }

    public function create(): void
    {
        $this->validate();

        $data = $this->pull(self::TASK_FIELDS);
        $data['is_all_day'] = (bool) $data['allDay'];
        unset($data['allDay']);
        $data['deadline'] = $this->deadlineForPersistence($data['deadline'], $data['is_all_day']);
        if ($data['status'] === TaskStatus::Done->value) {
            $data['completed_at'] = Carbon::now();
        }

        /** @var User $user */
        $user = auth('web')->user();
        $user->tasks()->create($data);
    }

    public function update(): void
    {
        $this->validate();

        $data = $this->pull(self::TASK_FIELDS);
        $data['is_all_day'] = (bool) $data['allDay'];
        unset($data['allDay']);
        $data['deadline'] = $this->deadlineForPersistence($data['deadline'], $data['is_all_day']);

        $this->task->fill($data);

        if ($this->task->isDirty('deadline') || $this->task->isDirty('is_all_day')) {
            $this->task->deadline_notified_at = null;
            $this->task->reminder_claim_token = null;
        }

        // Keep the completion rule in §3 consistent when the status changes:
        // "Done" always carries a completion time, every other status clears it.
        if ($this->task->status === TaskStatus::Done && $this->task->completed_at === null) {
            $this->task->completed_at = Carbon::now();
        } elseif ($this->task->status !== TaskStatus::Done) {
            $this->task->completed_at = null;
        }

        $this->task->save();
    }

    private function deadlineForPersistence(?string $deadline, bool $isAllDay): ?Carbon
    {
        if (blank($deadline)) {
            return null;
        }

        $parsed = Carbon::parse($deadline)->setTimezone(config('app.timezone'));

        return $isAllDay ? $parsed->startOfDay() : $parsed;
    }
}
