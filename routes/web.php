<?php

use App\Http\Controllers\PushSubscriptionController;
use App\Livewire\Calendar;
use App\Livewire\Dashboard;
use App\Livewire\Tasks;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Livewire\Volt\Volt;

Route::get('/', function () {
    return view('welcome');
})->name('home');

Route::get('/tasks', Tasks::class)
    ->name('tasks')->middleware('auth');

Route::get('/calendar', Calendar::class)
    ->name('calendar')->middleware('auth');

// Legacy /todo-list URLs redirect to the split screens. `?view=calendar`
// maps to /calendar, everything else to /tasks. Filter query parameters are
// preserved; only the `view` parameter is dropped.
Route::get('/todo-list', function (Request $request) {
    $query = $request->query();
    $view = $query['view'] ?? 'list';
    unset($query['view']);

    return redirect()->route($view === 'calendar' ? 'calendar' : 'tasks', $query);
})->middleware('auth');

Route::get('dashboard', Dashboard::class)
    ->middleware(['auth', 'verified'])
    ->name('dashboard');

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
