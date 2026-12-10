<?php

namespace Tests\Feature;

use App\Livewire\TaskList;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AppShellTest extends TestCase
{
    use RefreshDatabase;

    public function test_guests_are_redirected_to_the_login_page(): void
    {
        $this->get('/tasks')->assertRedirect('/login');
        $this->get('/calendar')->assertRedirect('/login');
        $this->get('/todo-list')->assertRedirect('/login');
    }

    public function test_the_shell_shows_the_four_navigation_items(): void
    {
        $user = User::factory()->create();
        $this->actingAs($user);

        $response = $this->get('/dashboard');

        $response->assertOk();
        $response->assertSee('Dashboard');
        $response->assertSee('Tasks');
        $response->assertSee('Calendar');
        $response->assertSee('Notification settings');
        $response->assertSee('Add task');
        $response->assertSee('hidden sm:inline lg:hidden', false);
        $response->assertSee('sm:hidden', false);
        $response->assertSee('max-sm:hidden', false);
        $response->assertSee('aria-label="Add task"', false);
    }

    public function test_the_tasks_screen_is_reachable(): void
    {
        $user = User::factory()->create();
        $this->actingAs($user);

        $response = $this->get('/tasks');

        $response->assertOk();
        $response->assertSee('Tasks');
        $response->assertSeeLivewire(TaskList::class);
        $response->assertDontSee('Create Task');
    }

    public function test_the_calendar_screen_is_reachable(): void
    {
        $user = User::factory()->create();
        $this->actingAs($user);

        $response = $this->get('/calendar');

        $response->assertOk();
        $response->assertSee('Calendar');
        $response->assertDontSee('Create Task');
    }

    public function test_the_settings_title_is_in_the_header_and_the_overview_remains_in_the_page(): void
    {
        $user = User::factory()->create();
        $this->actingAs($user);

        $response = $this->get('/settings/profile');

        $response->assertOk();
        $response->assertSee('Settings');
        $response->assertSee('Manage your profile and account settings');
    }

    public function test_the_todo_list_url_redirects_to_the_tasks_screen_preserving_filters(): void
    {
        $user = User::factory()->create();
        $this->actingAs($user);

        $this->get('/todo-list?search=foo&priority=high&status=overdue&sort=deadline')
            ->assertRedirect('/tasks?search=foo&priority=high&status=overdue&sort=deadline');
    }

    public function test_the_todo_list_url_with_the_calendar_view_redirects_to_the_calendar_screen_preserving_filters(): void
    {
        $user = User::factory()->create();
        $this->actingAs($user);

        $this->get('/todo-list?view=calendar&search=foo&priority=low')
            ->assertRedirect('/calendar?search=foo&priority=low');
    }

    public function test_the_todo_list_redirect_drops_an_unknown_view_parameter(): void
    {
        $user = User::factory()->create();
        $this->actingAs($user);

        $this->get('/todo-list?view=bogus&priority=medium')
            ->assertRedirect('/tasks?priority=medium');
    }
}
