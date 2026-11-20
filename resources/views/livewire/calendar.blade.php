<div class="mx-auto w-full px-1 sm:px-4">

    {{-- Notification Banner --}}
    <livewire:push-notification-banner />
    {{-- The task modal is mounted once in the app shell layout. --}}

    {{-- ================= Header ================= --}}
    <div class="border-b border-zinc-200 bg-white/90 backdrop-blur dark:border-zinc-700 dark:bg-zinc-800/90">
        <div class="space-y-2 py-2">

            {{-- Give the title row breathing room: the calendar-view wrapper only
                 carries px-1, which leaves the heading flush against the panel edge --}}
            <div class="flex items-center justify-between px-2 sm:px-0">
                <flux:heading
                    size="xl"
                    level="1"
                >
                    Calendar
                </flux:heading>

                <x-tasks.create-button />
            </div>
        </div>
    </div>

    {{-- ================= Calendar ================= --}}
    <livewire:calendar-view
        wire:key="calendar-view"
        wire:model.live="filters"
    />
</div>
