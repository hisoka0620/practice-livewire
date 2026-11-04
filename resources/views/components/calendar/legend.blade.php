{{-- Color key for the calendar chips, rendered inside the filter popover:
     priority shows as the chip's left color band, deadline status tints the
     chip's time label (Overdue/Due Soon). --}}
<div class="space-y-2.5 text-xs text-zinc-300">
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span class="font-medium text-zinc-100">Priority:</span>
        <div class="flex items-center gap-1.5">
            <span class="h-3 w-1 rounded-full bg-[#ef4444]"></span>
            <span class="text-zinc-100">High</span>
        </div>
        <div class="flex items-center gap-1.5">
            <span class="h-3 w-1 rounded-full bg-[#fbbf24]"></span>
            <span class="text-zinc-100">Medium</span>
        </div>
        <div class="flex items-center gap-1.5">
            <span class="h-3 w-1 rounded-full bg-[#3b82f6]"></span>
            <span class="text-zinc-100">Low</span>
        </div>
    </div>

    <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span class="font-medium text-zinc-100">Status:</span>
        <div class="flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-[2px] bg-[#0369A1]"></span>
            <span class="text-zinc-100">In Progress</span>
        </div>
        <div class="flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-[2px] bg-[#991B1B]"></span>
            <span class="text-zinc-100">Overdue</span>
        </div>
        <div class="flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-[2px] bg-[#D97706]"></span>
            <span class="text-zinc-100">Due Soon</span>
        </div>
        <div class="flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-[2px] bg-[#94a3b8]"></span>
            <span class="text-zinc-100">Completed / Others</span>
        </div>
    </div>
</div>
