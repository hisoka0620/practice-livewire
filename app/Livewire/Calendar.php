<?php

namespace App\Livewire;

use Livewire\Attributes\Url;
use Livewire\Component;

class Calendar extends Component
{
    #[Url(except: '')]
    public string $priority = '';

    #[Url(as: 'status', except: '')]
    public string $taskStatus = '';

    public array $filters = [
        'search' => '',
        'priority' => '',
        'taskStatus' => '',
    ];

    /**
     * Load tasks when the component is initialized
     */
    public function mount(): void
    {
        $this->syncFiltersFromURL();
    }

    private function syncFiltersFromURL(): void
    {
        $this->filters = [
            'search' => '',
            'priority' => $this->priority,
            'taskStatus' => $this->taskStatus,
        ];
    }

    private function applyFiltersToURL(): void
    {
        $this->priority = $this->filters['priority'] ?? '';
        $this->taskStatus = $this->filters['taskStatus'] ?? '';
    }

    /**
     * Runs when filters.priority or filters.taskStatus changes.
     */
    public function updatedFilters(mixed $value, ?string $key = null): void
    {
        $this->applyFiltersToURL();
    }

    /**
     * When the URL parameter is changed by external operations
     */
    public function updatedPriority(): void
    {
        $this->filters['priority'] = $this->priority;
    }

    public function updatedTaskStatus(): void
    {
        $this->filters['taskStatus'] = $this->taskStatus;
    }

    public function openCreateTaskModal(): void
    {
        $this->dispatch('open-task-modal')->to(TaskModal::class);
    }

    public function render()
    {
        return view('livewire.calendar');
    }
}
