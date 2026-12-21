@props(['heading'])

<div>
    <flux:heading size="md" level="2" class="rounded bg-zinc-600 px-2 py-1 text-center text-white">
        {{ $heading }}
    </flux:heading>
    <flux:text {{ $attributes->merge(['class' => 'mt-2 text-zinc-600 text-center']) }}> {{ $slot }} </flux:text>
</div>
