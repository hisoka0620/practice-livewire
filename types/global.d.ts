interface LivewireCommitPayload {
    component: {
        id: string;
        name: string;
    };
    commit: {
        updates?: Record<string, unknown>;
        calls?: Array<{
            method: string;
            params?: unknown[];
        }>;
    };
    succeed(callback: () => void): void;
    fail(callback: (error?: unknown) => void): void;
}

interface Window {
    Alpine: {
        data(name: string, component: unknown): void;
    };
    Livewire: {
        hook(
            name: string,
            callback: (payload: LivewireCommitPayload) => void,
        ): () => void;
    };
    __tooltipMedia?: {
        setMatches(value: boolean): void;
        readonly listenerCount: number;
    };
    __calendarMouseDownStats?: {
        added: number;
        removed: number;
        active: Set<EventListenerOrEventListenerObject | null>;
    };
    __calendarCommits?: Array<{
        componentId: string;
        componentName: string;
        updates?: Record<string, unknown>;
        calls?: unknown[];
    }>;
}

declare const Alpine: {
    $data(element: Element | null): {
        calendar: {
            getOption(name: string): unknown;
        };
    };
};

interface HTMLElement {
    _tippy?: unknown;
}
