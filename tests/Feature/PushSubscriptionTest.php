<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PushSubscriptionTest extends TestCase
{
    use RefreshDatabase;

    public function test_authenticated_user_can_store_subscription()
    {
        $user = User::factory()->create();

        $payload = [
            'endpoint' => 'https://example.test/endpoint',
            'keys' => [
                'p256dh' => 'public_key',
                'auth' => 'auth_token',
            ],
        ];

        $this->actingAs($user)
            ->postJson(route('push.subscriptions.store'), $payload)
            ->assertStatus(201);

        $this->assertDatabaseHas('push_subscriptions', [
            'subscribable_id' => $user->id,
            'endpoint' => 'https://example.test/endpoint',
        ]);
    }

    public function test_storing_the_same_endpoint_twice_updates_instead_of_duplicating()
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->postJson(route('push.subscriptions.store'), $this->subscriptionPayload())
            ->assertStatus(201);

        $this->actingAs($user)
            ->postJson(route('push.subscriptions.store'), $this->subscriptionPayload([
                'keys' => [
                    'p256dh' => 'rotated_public_key',
                    'auth' => 'rotated_auth_token',
                ],
            ]))
            ->assertStatus(200);

        $this->assertDatabaseCount('push_subscriptions', 1);
        $this->assertDatabaseHas('push_subscriptions', [
            'subscribable_id' => $user->id,
            'endpoint' => 'https://example.test/endpoint',
        ]);
    }

    public function test_authenticated_user_can_delete_own_subscription()
    {
        $user = User::factory()->create();
        $this->seedSubscription($user, 'https://example.test/endpoint');

        $this->actingAs($user)
            ->deleteJson(route('push.subscriptions.destroy'), [
                'endpoint' => 'https://example.test/endpoint',
            ])
            ->assertOk()
            ->assertJson(['message' => 'Subscription deleted.']);

        $this->assertDatabaseMissing('push_subscriptions', [
            'subscribable_id' => $user->id,
            'endpoint' => 'https://example.test/endpoint',
        ]);
    }

    public function test_deleting_another_users_subscription_leaves_it_untouched()
    {
        $owner = User::factory()->create();
        $otherUser = User::factory()->create();
        $this->seedSubscription($owner, 'https://example.test/endpoint');

        $this->actingAs($otherUser)
            ->deleteJson(route('push.subscriptions.destroy'), [
                'endpoint' => 'https://example.test/endpoint',
            ])
            ->assertOk();

        $this->assertDatabaseHas('push_subscriptions', [
            'subscribable_id' => $owner->id,
            'endpoint' => 'https://example.test/endpoint',
        ]);
    }

    public function test_deleting_a_nonexistent_subscription_succeeds_and_changes_nothing()
    {
        $user = User::factory()->create();
        $this->seedSubscription($user, 'https://example.test/endpoint');

        $this->actingAs($user)
            ->deleteJson(route('push.subscriptions.destroy'), [
                'endpoint' => 'https://example.test/absent',
            ])
            ->assertOk();

        $this->assertDatabaseHas('push_subscriptions', [
            'subscribable_id' => $user->id,
            'endpoint' => 'https://example.test/endpoint',
        ]);
        $this->assertDatabaseCount('push_subscriptions', 1);
    }

    public function test_guests_cannot_store_a_subscription()
    {
        $this->postJson(route('push.subscriptions.store'), $this->subscriptionPayload())
            ->assertUnauthorized();

        $this->assertDatabaseCount('push_subscriptions', 0);
    }

    public function test_guests_cannot_delete_a_subscription()
    {
        $user = User::factory()->create();
        $this->seedSubscription($user, 'https://example.test/endpoint');

        $this->deleteJson(route('push.subscriptions.destroy'), [
            'endpoint' => 'https://example.test/endpoint',
        ])->assertUnauthorized();

        $this->assertDatabaseHas('push_subscriptions', [
            'subscribable_id' => $user->id,
            'endpoint' => 'https://example.test/endpoint',
        ]);
    }

    public function test_store_requires_endpoint_and_both_keys()
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->postJson(route('push.subscriptions.store'), [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['endpoint', 'keys.p256dh', 'keys.auth']);

        $this->assertDatabaseCount('push_subscriptions', 0);
    }

    public function test_store_requires_a_valid_endpoint_url()
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->postJson(route('push.subscriptions.store'), $this->subscriptionPayload([
                'endpoint' => 'not-a-url',
            ]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('endpoint');

        $this->assertDatabaseCount('push_subscriptions', 0);
    }

    public function test_store_requires_string_subscription_keys()
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->postJson(route('push.subscriptions.store'), $this->subscriptionPayload([
                'keys' => [
                    'p256dh' => 12345,
                    'auth' => 'auth_token',
                ],
            ]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('keys.p256dh');

        $this->assertDatabaseCount('push_subscriptions', 0);
    }

    public function test_delete_requires_a_valid_endpoint_url()
    {
        $user = User::factory()->create();
        $this->seedSubscription($user, 'https://example.test/endpoint');

        $this->actingAs($user)
            ->deleteJson(route('push.subscriptions.destroy'), [
                'endpoint' => 'not-a-url',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('endpoint');

        $this->assertDatabaseHas('push_subscriptions', [
            'subscribable_id' => $user->id,
            'endpoint' => 'https://example.test/endpoint',
        ]);
    }

    private function subscriptionPayload(array $overrides = []): array
    {
        return array_merge([
            'endpoint' => 'https://example.test/endpoint',
            'keys' => [
                'p256dh' => 'public_key',
                'auth' => 'auth_token',
            ],
        ], $overrides);
    }

    private function seedSubscription(User $user, string $endpoint): void
    {
        $user->updatePushSubscription($endpoint, 'public_key', 'auth_token', 'aesgcm');
    }
}
