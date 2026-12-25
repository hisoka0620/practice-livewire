<?php

namespace App\View\Components\Tasks;

use App\Models\Task as TaskModel;
use App\Presenters\TaskPresenter;
use Illuminate\Contracts\View\View;
use Illuminate\View\Component;

final class DashboardRow extends Component
{
    public readonly TaskPresenter $presenter;

    public function __construct(public readonly TaskModel $task)
    {
        $this->presenter = new TaskPresenter($task);
    }

    public function render(): View
    {
        return view('components.tasks.dashboard-row');
    }
}
