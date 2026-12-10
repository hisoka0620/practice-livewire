<div class="mx-auto w-full px-1 sm:px-4">

    {{-- Notification Banner --}}
    <livewire:push-notification-banner />
    {{-- The task modal is mounted once in the app shell layout. --}}

    {{-- ================= Calendar ================= --}}
    <livewire:calendar-view
        wire:key="calendar-view"
        wire:model.live="filters"
    />
</div>
