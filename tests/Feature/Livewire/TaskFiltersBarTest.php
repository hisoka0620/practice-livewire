<?php

use App\Livewire\TaskFiltersBar;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Livewire\Livewire;

uses(RefreshDatabase::class);

it('offers the four sort choices and defaults to created newest first', function () {
    Livewire::test(TaskFiltersBar::class)
        ->assertSet('sortOption', 'created:desc')
        ->assertSee('Deadline: soonest first')
        ->assertSee('Deadline: latest first')
        ->assertSee('Created: newest first')
        ->assertSee('Created: oldest first');
});

it('restores the sort select from the filter pair', function () {
    Livewire::test(TaskFiltersBar::class, [
        'filters' => [
            'search' => '',
            'priority' => '',
            'taskStatus' => '',
            'sort' => 'deadline',
            'direction' => 'desc',
        ],
    ])->assertSet('sortOption', 'deadline:desc');
});

it('sets both sort parameters when the select changes', function () {
    Livewire::test(TaskFiltersBar::class)
        ->set('sortOption', 'deadline:desc')
        ->assertSet('filters.sort', 'deadline')
        ->assertSet('filters.direction', 'desc')
        ->set('sortOption', 'created:asc')
        ->assertSet('filters.sort', 'created')
        ->assertSet('filters.direction', 'asc');
});
