<?php

use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

const SEED_URL = '/testing/seed';
const SEED_TOKEN = 'e2e-seed-feature-test-token';
const SEED_HEADERS = ['X-E2E-Seed-Token' => SEED_TOKEN];

beforeEach(function () {
    config(['e2e.token' => SEED_TOKEN]);
});

function seedPayload(array $overrides = []): array
{
    return [
        'email' => 'seed-user@example.test',
        'tasks' => [
            [
                'title' => 'Seeded task',
                'deadline' => '2026-10-01T08:30:00-07:00',
                'priority' => 'high',
            ],
        ],
        ...$overrides,
    ];
}

it('rejects requests without the seed token', function () {
    config(['e2e.token' => SEED_TOKEN]);

    $this->postJson(SEED_URL, seedPayload())->assertForbidden();
});

it('rejects requests with a wrong seed token', function () {
    $this->postJson(SEED_URL, seedPayload(), ['X-E2E-Seed-Token' => 'wrong-token'])
        ->assertForbidden();
});

it('validates the seed payload', function (array $overrides, string $invalidKey) {
    config(['e2e.token' => SEED_TOKEN]);

    $this->postJson(SEED_URL, seedPayload($overrides), SEED_HEADERS)
        ->assertJsonValidationErrors($invalidKey);
})->with([
    'missing email' => [['email' => null], 'email'],
    'invalid email' => [['email' => 'not-an-email'], 'email'],
    'missing tasks key' => [['tasks' => null], 'tasks'],
    'empty task title' => [['tasks' => [['title' => '']]], 'tasks.0.title'],
    'whitespace only title' => [['tasks' => [['title' => ' 　 ']]], 'tasks.0.title'],
    'unknown priority' => [['tasks' => [['title' => 'x', 'priority' => 'urgent']]], 'tasks.0.priority'],
    'unparseable deadline' => [['tasks' => [['title' => 'x', 'deadline' => 'not-a-date']]], 'tasks.0.deadline'],
]);

it('creates the user and seeds its tasks', function () {
    config(['e2e.token' => SEED_TOKEN]);

    $this->postJson(SEED_URL, seedPayload(), SEED_HEADERS)
        ->assertCreated()
        ->assertJson(['email' => 'seed-user@example.test', 'task_count' => 1]);

    $user = User::query()->where('email', 'seed-user@example.test')->firstOrFail();
    expect($user->name)->toBe('Calendar E2E User');

    $task = $user->tasks()->sole();
    expect($task->title)->toBe('Seeded task');
    expect($task->priority)->toBe('high');
    // Deadlines persist in the application timezone (Asia/Tokyo):
    // Oct 1 08:30 -07:00 is Oct 2 00:30 in Tokyo.
    expect($task->deadline->format('Y-m-d H:i:s'))->toBe('2026-10-02 00:30:00');
});

it('resets existing tasks so seeding is idempotent', function () {
    config(['e2e.token' => SEED_TOKEN]);

    $user = User::factory()->create(['email' => 'seed-user@example.test']);
    Task::factory()->for($user)->create(['title' => 'Stale task']);

    $this->postJson(SEED_URL, seedPayload(), SEED_HEADERS)
        ->assertCreated()
        ->assertJson(['task_count' => 1]);

    expect($user->tasks()->count())->toBe(1);
    expect($user->tasks()->sole()->title)->toBe('Seeded task');
});

it('seeds a bare user without tasks', function () {
    config(['e2e.token' => SEED_TOKEN]);

    $this->postJson(SEED_URL, seedPayload(['tasks' => []]), SEED_HEADERS)
        ->assertCreated()
        ->assertJson(['task_count' => 0]);

    expect(User::query()->where('email', 'seed-user@example.test')->exists())->toBeTrue();
});

it('clears deadline_notified_at state when seeding a fresh task', function () {
    config(['e2e.token' => SEED_TOKEN]);

    $this->postJson(SEED_URL, seedPayload(), SEED_HEADERS)
        ->assertCreated();

    $task = User::query()->where('email', 'seed-user@example.test')->firstOrFail()->tasks()->sole();
    expect($task->deadline_notified_at)->toBeNull();
});

it('persists description, status, and all-day deadlines', function () {
    config(['e2e.token' => SEED_TOKEN]);

    $this->postJson(SEED_URL, seedPayload([
        'tasks' => [[
            'title' => 'All-day seeded task',
            'description' => 'Fixture description',
            'status' => 'done',
            'is_all_day' => true,
            'deadline' => '2026-10-03',
        ]],
    ]), SEED_HEADERS)->assertCreated();

    $task = User::query()->where('email', 'seed-user@example.test')->firstOrFail()->tasks()->sole();

    expect($task->description)->toBe('Fixture description')
        ->and($task->status->value)->toBe('done')
        ->and($task->is_all_day)->toBeTrue()
        ->and($task->deadline->format('Y-m-d H:i:s'))->toBe('2026-10-03 00:00:00');
});

it('rejects invalid seeded statuses and all-day flags', function (array $task, string $invalidKey) {
    config(['e2e.token' => SEED_TOKEN]);

    $this->postJson(SEED_URL, seedPayload(['tasks' => [$task]]), SEED_HEADERS)
        ->assertJsonValidationErrors($invalidKey);
})->with([
    'unknown status' => [['title' => 'x', 'status' => 'blocked'], 'tasks.0.status'],
    'non-boolean all-day flag' => [['title' => 'x', 'is_all_day' => 'yes'], 'tasks.0.is_all_day'],
]);

it('rejects more than 250 seeded tasks', function () {
    config(['e2e.token' => SEED_TOKEN]);

    $tasks = array_map(
        fn (int $index) => ['title' => "Task {$index}"],
        range(1, 251),
    );

    $this->postJson(SEED_URL, seedPayload(['tasks' => $tasks]), SEED_HEADERS)
        ->assertJsonValidationErrors('tasks');
});
