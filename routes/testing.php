<?php

use App\Http\Controllers\Testing\E2eSeedController;
use Illuminate\Support\Facades\Route;

// Loaded only when APP_ENV=testing (see bootstrap/app.php). The Playwright
// E2E suite seeds its per-test users and tasks through this endpoint; it is
// never part of the production route surface.
Route::post('/testing/seed', [E2eSeedController::class, 'store'])
    ->name('testing.seed');
