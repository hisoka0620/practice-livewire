<?php

namespace App\Http\Controllers\Testing;

use App\Application\Tasks\TaskActions;
use App\Http\Controllers\Controller;
use App\Http\Requests\Testing\SeedUserRequest;
use App\Models\User;
use Illuminate\Http\JsonResponse;

/**
 * Test-only endpoint for the Playwright E2E suite: creates (or resets) the
 * E2E account for an email and seeds its tasks in one call, so specs no
 * longer have to build fixture data through the UI. Registered only when
 * APP_ENV=testing (bootstrap/app.php) and guarded by the seed token
 * (SeedUserRequest::authorize).
 */
final class E2eSeedController extends Controller
{
    public function __construct(private readonly TaskActions $actions)
    {
        //
    }

    public function store(SeedUserRequest $request): JsonResponse
    {
        $email = (string) $request->validated('email');

        $user = User::query()->firstWhere('email', $email)
            ?? User::factory()->create([
                'name' => 'Calendar E2E User',
                'email' => $email,
            ]);

        // Reset semantics make seeding idempotent: re-running a test always
        // starts from exactly the tasks in the request payload.
        $user->tasks()->delete();

        foreach ((array) $request->validated('tasks') as $attributes) {
            $this->actions->create($user, $attributes);
        }

        return response()->json([
            'email' => $user->email,
            'task_count' => $user->tasks()->count(),
        ], 201);
    }
}
