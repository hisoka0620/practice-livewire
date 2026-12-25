@props(['swatchClass' => 'h-3 w-1', 'labelClass' => 'text-zinc-900 dark:text-zinc-100'])

{{-- Shared priority key for the desktop legend and the compact mobile legend.
     Class strings stay literal so Tailwind can see them; labels come from the
     same enum that drives the filter selects. --}}
@php
    $swatches = [
        \App\Enums\TaskPriority::High->value => 'bg-priority-high',
        \App\Enums\TaskPriority::Medium->value => 'bg-priority-medium',
        \App\Enums\TaskPriority::Low->value => 'bg-priority-low',
    ];
@endphp

@foreach ($swatches as $value => $colorClass)
    <div class="flex items-center gap-1.5">
        <span class="{{ $swatchClass }} rounded-full {{ $colorClass }}"></span>
        <span class="{{ $labelClass }}">{{ \App\Enums\TaskPriority::from($value)->label() }}</span>
    </div>
@endforeach
