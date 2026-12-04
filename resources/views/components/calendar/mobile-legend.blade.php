{{-- Mobile-only priority key under the compact month grid. The interactive
     legend (including deadline statuses) stays in the existing Filter bottom
     sheet; this one only mirrors the dot colors shown in the day cells. --}}
<div
    data-calendar-mobile-legend
    class="hidden items-center justify-end gap-x-3 border-t border-zinc-200 px-2 pt-2 text-xs text-zinc-600 max-sm:flex dark:border-zinc-700 dark:text-zinc-300"
>
    <x-calendar.priority-swatches swatch-class="size-2" label-class="" />
</div>
