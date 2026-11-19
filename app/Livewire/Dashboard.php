<?php

namespace App\Livewire;

use App\Application\Tasks\TaskQuery;
use App\Models\User;
use Illuminate\Support\Facades\Auth;
use Livewire\Attributes\On;
use Livewire\Component;

class Dashboard extends Component
{
    public function render()
    {
        /** @var User $user */
        $user = Auth::user();
        $query = app(TaskQuery::class);

        return view('livewire.dashboard', [
            'summary' => $query->summary($user),
            'lists' => $query->dashboardLists($user),
            'priorityCounts' => $query->incompleteCountsByPriority($user),
        ]);
    }

    #[On('task-saved')]
    #[On('task-deleted')]
    public function refresh(): void
    {
        // A re-render reloads the summaries and lists.
    }
}
