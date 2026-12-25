<?php

namespace App\Providers;

use App\Models\Task;
use App\Notifications\Channels\ReliableWebPushChannel;
use App\Policies\TaskPolicy;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Str;
use Minishlink\WebPush\WebPush;
use NotificationChannels\WebPush\ReportHandler;
use NotificationChannels\WebPush\ReportHandlerInterface;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        Gate::policy(Task::class, TaskPolicy::class);

        // The webpush package registers its contextual bindings for its own
        // WebPushChannel class only. The reliable channel subclass needs
        // the same construction, so mirror the package binding for it
        // (VAPID auth array built from the same config keys).
        $this->app->when(ReliableWebPushChannel::class)
            ->needs(WebPush::class)
            ->give(fn (): WebPush => (new WebPush(
                $this->webPushAuth(), [], 30, config('webpush.client_options', [])
            ))
                ->setReuseVAPIDHeaders(true)
                ->setAutomaticPadding(config('webpush.automatic_padding')));

        $this->app->when(ReliableWebPushChannel::class)
            ->needs(ReportHandlerInterface::class)
            ->give(ReportHandler::class);
    }

    /**
     * Build the minishlink VAPID auth array from config, mirroring the
     * webpush package service provider.
     *
     * @return array<string, mixed>
     */
    private function webPushAuth(): array
    {
        $config = [];
        $webpush = config('webpush');
        $publicKey = $webpush['vapid']['public_key'];
        $privateKey = $webpush['vapid']['private_key'];
        $config['VAPID'] = ['publicKey' => $publicKey, 'privateKey' => $privateKey];
        $config['VAPID']['subject'] = $webpush['vapid']['subject'];

        if (empty($config['VAPID']['subject'])) {
            $config['VAPID']['subject'] = url('/');
        }

        if (! empty($webpush['vapid']['pem_file'])) {
            $config['VAPID']['pemFile'] = $webpush['vapid']['pem_file'];
        }

        if (Str::startsWith($config['VAPID']['pemFile'] ?? '', 'storage')) {
            $config['VAPID']['pemFile'] = base_path($config['VAPID']['pemFile']);
        }

        return $config;
    }
}
