<?php

namespace App\Livewire;

use App\Application\Tasks\TaskActions;
use App\Livewire\Attributes\Url;
use App\Livewire\Forms\TaskForm;
use App\Models\Task;
use App\Models\User;
use Illuminate\Support\Facades\Auth;
use Livewire\Attributes\On;
use Livewire\Component;

class TaskModal extends Component
{
    public TaskForm $form;

    public ?Task $task = null;

    public bool $show = false;

    #[Url(as: 'create', except: 0)]
    public int $createTask = 0;

    #[Url(as: 'edit', except: 0)]
    public int $editTaskId = 0;

    public function mount(): void
    {
        if ($this->editTaskId) {
            $this->open($this->editTaskId);
        } elseif ($this->createTask === 1) {
            $this->open();
        }
    }

    #[On('open-task-modal')]
    public function open(?int $taskId = null, ?string $prefillDeadline = null): void
    {
        $this->resetErrorBag();
        $this->form->reset();
        $this->reset(['task', 'editTaskId', 'createTask']);

        if ($taskId) {
            /** @var User $user */
            $user = Auth::user();
            $task = $user->tasks()->findOrFail($taskId);
            $this->authorize('view', $task);
            $this->task = $task;
            $this->form->setTask($this->task);
            $this->editTaskId = $taskId;
        } elseif ($prefillDeadline) {
            $this->form->setDeadlineDate($prefillDeadline);
            $this->createTask = 1;
        } else {
            $this->createTask = 1;
        }

        $this->show = true;
    }

    public function save(): void
    {
        $this->task ? $this->updateTask() : $this->createTask();
        $this->dispatch('task-saved');
        $this->close();
    }

    public function toggleCompletion(): void
    {
        if (! $this->task) {
            return;
        }

        $this->task = app(TaskActions::class)->toggleCompletion(
            Auth::user(),
            $this->task->getKey(),
        );

        $this->dispatch('task-saved');
    }

    public function deleteTask(): void
    {
        if (! $this->task) {
            return;
        }

        app(TaskActions::class)->delete(
            Auth::user(),
            $this->task->getKey(),
        );

        $this->dispatch('task-deleted');
        $this->dispatch('task-saved');
        $this->close();
    }

    private function createTask(): void
    {
        $this->authorize('create', Task::class);
        $this->form->create();
    }

    private function updateTask(): void
    {
        $this->authorize('update', $this->task);
        $this->form->update();
    }

    public function close(): void
    {
        $this->form->reset();
        $this->reset(['task', 'show', 'editTaskId', 'createTask']);
    }

    public function render()
    {
        return view('livewire.task-modal');
    }
}
