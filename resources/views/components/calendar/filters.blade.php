<div class="flex flex-col gap-2.5 text-zinc-900 dark:text-zinc-100 sm:flex-row sm:flex-wrap sm:items-center lg:flex-nowrap">

    {{-- Priority filter --}}
    <x-calendar.priority-filter />

    {{-- Status filter --}}
    <x-calendar.status-filter />

    {{-- Reset, shown only when a filter is active --}}
    <x-calendar.clear-filters />
</div>
