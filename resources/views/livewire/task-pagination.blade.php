@if ($paginator->hasPages())
    <div class="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p
            class="text-sm text-zinc-500 dark:text-zinc-400"
            data-pagination-summary="{{ $paginator->firstItem() }}-{{ $paginator->lastItem() }}-of-{{ $paginator->total() }}"
        >
            Showing
            <span class="font-medium text-zinc-700 dark:text-zinc-200">{{ $paginator->firstItem() }}</span>
            to
            <span class="font-medium text-zinc-700 dark:text-zinc-200">{{ $paginator->lastItem() }}</span>
            of
            <span class="font-medium text-zinc-700 dark:text-zinc-200">{{ $paginator->total() }}</span>
        </p>

        <nav
            role="navigation"
            aria-label="Pagination"
            class="flex flex-wrap items-center gap-1"
        >
            <button
                type="button"
                wire:click="previousPage"
                wire:loading.attr="disabled"
                @disabled($paginator->onFirstPage())
                class="inline-flex min-h-9 items-center justify-center rounded-md border border-zinc-200 bg-white px-3 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-sky-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800/90 dark:text-zinc-200 dark:hover:bg-zinc-700/60"
            >
                Previous
            </button>

            <span class="hidden items-center gap-1 sm:flex">
                @foreach ($paginator->getUrlRange(
                    max(1, $paginator->currentPage() - 2),
                    min($paginator->lastPage(), $paginator->currentPage() + 2),
                ) as $page => $url)
                    <button
                        type="button"
                        wire:click="gotoPage({{ $page }})"
                        wire:loading.attr="disabled"
                        @if ($page === $paginator->currentPage()) aria-current="page" @endif
                        aria-label="Go to page {{ $page }}"
                        class="inline-flex min-h-9 min-w-9 items-center justify-center rounded-md border px-2 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-sky-500 disabled:cursor-not-allowed disabled:opacity-50 {{ $page === $paginator->currentPage() ? 'border-zinc-700 bg-zinc-700 text-zinc-100 dark:border-zinc-600 dark:bg-zinc-700 dark:text-zinc-100' : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800/90 dark:text-zinc-200 dark:hover:bg-zinc-700/60' }}"
                    >
                        {{ $page }}
                    </button>
                @endforeach
            </span>

            <button
                type="button"
                wire:click="nextPage"
                wire:loading.attr="disabled"
                @disabled(! $paginator->hasMorePages())
                class="inline-flex min-h-9 items-center justify-center rounded-md border border-zinc-200 bg-white px-3 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-sky-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800/90 dark:text-zinc-200 dark:hover:bg-zinc-700/60"
            >
                Next
            </button>
        </nav>
    </div>
@endif
