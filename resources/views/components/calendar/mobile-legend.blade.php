{{-- Mobile-only priority key under the compact month grid. The interactive
     legend (including deadline statuses) stays in the existing Filter bottom
     sheet; this one only mirrors the dot colors shown in the day cells. --}}
<div
    data-calendar-mobile-legend
    class="hidden items-center justify-end gap-x-3 border-t border-zinc-200 px-2 pt-2 text-xs text-zinc-600 max-sm:flex dark:border-zinc-700 dark:text-zinc-300"
>
    <div class="flex items-center gap-1.5">
        <span class="size-2 rounded-full bg-priority-high"></span>
        <span>High</span>
    </div>
    <div class="flex items-center gap-1.5">
        <span class="size-2 rounded-full bg-priority-medium"></span>
        <span>Medium</span>
    </div>
    <div class="flex items-center gap-1.5">
        <span class="size-2 rounded-full bg-priority-low"></span>
        <span>Low</span>
    </div>
</div>
