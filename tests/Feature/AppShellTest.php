<?php

namespace Tests\Feature;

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
    }

    public function test_the_tasks_placeholder_screen_is_reachable(): void
    {
        $user = User::factory()->create();
        $this->actingAs($user);

        $response = $this->get('/tasks');

        $response->assertOk();
        $response->assertSee('Tasks');
    }

    public function test_the_calendar_placeholder_screen_is_reachable(): void
    {
        $user = User::factory()->create();
        $this->actingAs($user);

        $response = $this->get('/calendar');

        $response->assertOk();
        $response->assertSee('Calendar');
    }
}
