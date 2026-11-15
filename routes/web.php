<?php

use App\Http\Controllers\PushSubscriptionController;
use App\Livewire\TodoList;
use Illuminate\Support\Facades\Route;
use Livewire\Volt\Volt;

Route::get('/', function () {
    return view('welcome');
})->name('home');

Route::get('/todo-list', TodoList::class)
    ->name('todos.index')->middleware('auth');

Route::view('dashboard', 'dashboard')
    ->middleware(['auth', 'verified'])
    ->name('dashboard');

// Placeholder screens until the Tasks and Calendar screens are implemented.
Route::view('tasks', 'tasks')->middleware('auth')->name('tasks');
Route::view('calendar', 'calendar')->middleware('auth')->name('calendar');

Route::middleware(['auth'])->group(function () {
    Route::redirect('settings', 'settings/profile');

    Volt::route('settings/profile', 'settings.profile')->name('settings.profile');
    Volt::route('settings/password', 'settings.password')->name('settings.password');
    Volt::route('settings/appearance', 'settings.appearance')->name('settings.appearance');
    Volt::route('settings/notifications', 'settings.notifications')->name('settings.notifications');

    // push subscription endpoint
    Route::post('/push/subscriptions', [PushSubscriptionController::class, 'store'])->name('push.subscriptions.store');
    Route::delete('/push/subscriptions', [PushSubscriptionController::class, 'destroy'])->name('push.subscriptions.destroy');
});

require __DIR__.'/auth.php';
