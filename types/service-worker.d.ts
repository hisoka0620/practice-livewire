interface ExtendableEvent extends Event {
    waitUntil(promise: PromiseLike<unknown>): void;
}

interface PushEvent extends ExtendableEvent {
    readonly data: {
        json(): unknown;
    } | null;
}

interface NotificationEvent extends ExtendableEvent {
    readonly action: string;
    readonly notification: Notification;
}

interface ServiceWorkerRegistrationLike {
    showNotification(
        title: string,
        options: NotificationOptions,
    ): Promise<void>;
}

interface ServiceWorkerClientsLike {
    matchAll(options: {
        type: "window";
        includeUncontrolled: boolean;
    }): Promise<Array<{ url: string; focus(): Promise<unknown> }>>;
    openWindow?(url: string): Promise<unknown>;
}

interface WorkerGlobalScope {
    registration: ServiceWorkerRegistrationLike;
    addEventListener(
        type: "push",
        listener: (event: PushEvent) => void,
    ): void;
    addEventListener(
        type: "notificationclick",
        listener: (event: NotificationEvent) => void,
    ): void;
}

declare const clients: ServiceWorkerClientsLike;
