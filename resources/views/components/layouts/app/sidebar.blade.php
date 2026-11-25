@props([
    'title' => null,
])

<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
    <head>
        @include('partials.head')
    </head>
    <body class="min-h-screen bg-white dark:bg-zinc-800">
        <flux:sidebar sticky collapsible="mobile" class="border-e border-zinc-200 bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900">
            <flux:sidebar.toggle class="lg:hidden" icon="x-mark" />

            <a href="{{ route('dashboard') }}" class="flex items-center space-x-2 rtl:space-x-reverse" wire:navigate>
                <x-app-logo />
            </a>

            <flux:navlist>
                <flux:navlist.item icon="chart-pie" :href="route('dashboard')" :current="request()->routeIs('dashboard')" wire:navigate>
                    {{ __('Dashboard') }}
                </flux:navlist.item>
                <flux:navlist.item icon="queue-list" :href="route('tasks')" :current="request()->routeIs('tasks')" wire:navigate>
                    {{ __('Tasks') }}
                </flux:navlist.item>
                <flux:navlist.item icon="calendar-days" :href="route('calendar')" :current="request()->routeIs('calendar')" wire:navigate>
                    {{ __('Calendar') }}
                </flux:navlist.item>
                <flux:navlist.item icon="bell" :href="route('settings.notifications')" :current="request()->routeIs('settings.notifications')" wire:navigate>
                    {{ __('Notification settings') }}
                </flux:navlist.item>
            </flux:navlist>

            <flux:spacer />

            <div class="flex items-center gap-3 rounded-lg bg-zinc-200/50 p-2 dark:bg-zinc-800">
                <span class="flex size-9 shrink-0 items-center justify-center rounded-lg bg-neutral-200 text-sm font-semibold text-black dark:bg-neutral-700 dark:text-white">
                    {{ auth()->user()->initials() }}
                </span>

                <div class="grid flex-1 text-start text-sm leading-tight">
                    <span class="truncate font-semibold">{{ auth()->user()->name }}</span>
                    <span class="truncate text-xs text-zinc-500 dark:text-zinc-400">{{ auth()->user()->email }}</span>
                </div>

                <form method="POST" action="{{ route('logout') }}">
                    @csrf
                    <flux:button
                        icon="arrow-right-start-on-rectangle"
                        variant="ghost"
                        type="submit"
                        :aria-label="__('Log Out')"
                    />
                </form>
            </div>
        </flux:sidebar>

        <flux:header class="border-b border-zinc-200 bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900">
            <flux:sidebar.toggle class="lg:hidden" icon="bars-2" />

            <flux:heading size="lg" level="1">
                <span class="hidden sm:inline lg:hidden">
                    TaskFlow<span aria-hidden="true"> / </span>
                </span>
                {{ $title ?? match (true) {
                    request()->routeIs('dashboard') => __('Dashboard'),
                    request()->routeIs('tasks') => __('Tasks'),
                    request()->routeIs('calendar') => __('Calendar'),
                    request()->routeIs('settings.*') => __('Settings'),
                    default => null,
                } }}
            </flux:heading>

            <flux:spacer />

            <flux:button
                variant="primary"
                icon="plus"
                class="sm:hidden"
                x-data
                x-on:click="Livewire.dispatch('open-task-modal')"
                :aria-label="__('app.add_task')"
            />

            <flux:button
                variant="primary"
                icon="plus"
                class="max-sm:hidden"
                x-data
                x-on:click="Livewire.dispatch('open-task-modal')"
                :aria-label="__('app.add_task')"
            >
                {{ __('app.add_task') }}
            </flux:button>
        </flux:header>

        <flux:main class="p-4! lg:p-5! has-[#task-calendar]:px-0! sm:has-[#task-calendar]:pt-4! sm:has-[#task-calendar]:pb-0!">
            <div class="mx-auto w-full max-w-[1440px]">
                {{ $slot }}
            </div>
        </flux:main>

        <livewire:task-modal />

        @fluxScripts
    </body>
</html>
