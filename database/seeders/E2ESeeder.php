<?php

namespace Database\Seeders;

use App\Models\Task;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;

class E2ESeeder extends Seeder
{
    /**
     * One user per spec file, keyed by the `calendar-<name>` part of the
     * spec's file name. support/calendar.ts derives the sign-in email from
     * the calling spec's file name, so every Playwright worker acts on its
     * own task list: parallel specs' fixtures and failure residue never
     * cross user boundaries.
     *
     * This is the spec-level fallback: tests that need their own fixture
     * data seed a dedicated account per test through the test-only
     * /testing/seed endpoint instead (support/seed.ts).
     */
    private const SPEC_SLUGS = [
        'calendar-actions',
        'calendar-chip-overlay',
        'calendar-chips',
        'calendar-css-more-link',
        'calendar-date-picker',
        'calendar-dst-range',
        'calendar-interactions',
        'calendar-lifecycle',
        'calendar-more-link-mobile',
        'calendar-more-popover',
        'calendar-popover-week',
        'calendar-screenshot',
        'calendar-search',
        'calendar-timezone',
        'calendar-toolbar',
        'calendar-toolbar-layout',
        'calendar-toolbar-sizing',
        'calendar-url-state',
    ];

    public function run(): void
    {
        foreach (self::SPEC_SLUGS as $slug) {
            $user = User::factory()->create([
                // Same name for every account so the avatar initials stay
                // pixel-stable for the screenshot suite.
                'name' => 'Calendar E2E User',
                'email' => "{$slug}@example.test",
            ]);

            Task::factory()->for($user)->create([
                'title' => 'Timezone boundary task',
                'priority' => 'high',
                'is_completed' => false,
                'deadline' => Carbon::parse('2026-10-02 00:30:00', 'Asia/Tokyo'),
            ]);
        }
    }
}
