// More-link popover ownership: FullCalendar creates and re-creates popovers
// with inline coordinates. These methods keep a desktop popover anchored to
// its source across resizes and guarantee mobile never owns one.

import { formatDayKey } from "./daily-list.js";

/**
 * Resolve the local day key of a "+N more" link. Some week-view badges do
 * not carry `date`, but their time column does.
 * @param {{date?: Date, el?: {closest?: (selector: string) => any} | null}} info
 * @returns {string | null}
 */
export function moreLinkDayKey(info) {
    if (info.date instanceof Date) return formatDayKey(info.date);
    return (
        info.el?.closest?.(".fc-timegrid-col")?.getAttribute("data-date") ??
        null
    );
}

/**
 * Clamp an open popover inside its offset parent. Month cells need a small
 * offset above the cell; week badges anchor at their exact top. Geometry is
 * relative to the harness because `window.innerWidth` is stale under Chrome's
 * device-toolbar emulation.
 * @param {{popover: {left: number, top: number, width: number}, parent: {left: number, top: number, width: number}, anchor: {left: number, top: number}, isWeek: boolean}} input
 * @returns {{left: number, top: number}}
 */
export function clampPopoverPosition({ popover, parent, anchor, isWeek }) {
    const maxLeft = parent.width - popover.width - 8;
    const left = Math.max(0, Math.min(anchor.left - parent.left, maxLeft));
    const top = isWeek
        ? anchor.top - parent.top
        : anchor.top - parent.top - 2;

    return { left, top };
}

export const popoverMethods = {
    observeMobilePopovers() {
        this._popoverObserver?.disconnect();
        if (typeof MutationObserver === "undefined") return;

        // Observe the whole document: FullCalendar may append its popover
        // outside #task-calendar when the harness is re-created on resize.
        // Mobile never owns a popover, so remove any node that appears.
        this._popoverObserver = new MutationObserver(() => {
            if (!this.isMobile) return;
            if (document.querySelector(".fc-popover")) {
                this.closeOpenPopover();
            }
        });
        this._popoverObserver.observe(document, {
            childList: true,
            subtree: true,
        });
    },

    /**
     * Find the week-view "+N more" badge that owns the open popover. The
     * clicked element is authoritative: mount order cannot distinguish
     * several collision clusters in one column. If FullCalendar replaced the
     * badge during a resize, look inside the day column — never the all-day
     * .fc-daygrid-day, which shares the popover's data-date but is not the
     * badge's source — and pick the badge nearest the recorded inline top.
     */
    resolveWeekMoreLink(date) {
        const saved = this._moreLinkAnchor;
        if (
            saved?.el?.isConnected &&
            saved.el.classList?.contains("fc-timegrid-more-link")
        ) {
            return saved.el;
        }

        if (!date) return null;
        const column = document.querySelector(
            `#task-calendar .fc-timeGridWeek-view .fc-timegrid-col[data-date="${date}"]`,
        );
        const badges = /** @type {HTMLElement[]} */ (Array.from(
            column?.querySelectorAll(".fc-timegrid-more-link") ?? [],
        ));
        if (!badges.length) return null;

        const target = Number.parseFloat(saved?.top ?? "");
        if (!Number.isFinite(target)) return badges[0];

        let best = badges[0];
        let bestDelta = Number.POSITIVE_INFINITY;
        for (const badge of badges) {
            const top = Number.parseFloat(badge.style.top);
            const delta = Number.isFinite(top)
                ? Math.abs(top - target)
                : Number.POSITIVE_INFINITY;
            if (delta < bestDelta) {
                best = badge;
                bestDelta = delta;
            }
        }
        return best;
    },

    /**
     * Keep an open popover aligned to its source while the viewport changes.
     * Month view anchors to the day cell. Week view anchors to the clicked
     * "+N more" badge: a .fc-timegrid-col spans the whole day (its top is the
     * time grid's top, not the badge's row), while the all-day .fc-daygrid-day
     * shares the popover's data-date but is not its source.
     */
    repositionOpenPopover() {
        const popover = /** @type {HTMLElement | null} */ (
            document.querySelector("#task-calendar .fc-popover")
        );
        if (!popover) return;

        const parent = popover.offsetParent;
        if (!parent) return;

        const isWeek = this.calendar?.view.type === "timeGridWeek";
        const date = popover.getAttribute("data-date") || this._moreLinkAnchor?.date;
        let anchor;
        if (isWeek) {
            anchor = this.resolveWeekMoreLink(date);
        } else {
            const selector = `#task-calendar [data-date="${date}"].fc-daygrid-day`;
            anchor = date
                ? document.querySelector(selector)
                : (this._moreLinkAnchor?.el?.closest(".fc-daygrid-day") ?? null);
        }
        if (!anchor) {
            this.closeOpenPopover();
            return;
        }

        const { left, top } = clampPopoverPosition({
            popover: popover.getBoundingClientRect(),
            parent: parent.getBoundingClientRect(),
            anchor: anchor.getBoundingClientRect(),
            isWeek,
        });
        popover.style.left = `${left}px`;
        popover.style.top = `${top}px`;
    },

    assertNoMobilePopover() {
        if (!import.meta.env?.DEV || !this.isMobile) return;
        if (document.querySelector("#task-calendar .fc-popover")) {
            console.error(
                "[calendar] a popover still exists in the mobile month view",
            );
        }
    },

    closeOpenPopover() {
        const popover = document.querySelector(".fc-popover");
        if (!popover) return;

        const close = /** @type {HTMLElement | null} */ (
            popover.querySelector(".fc-popover-close")
        );
        if (close) {
            close.click();
        }
        // FullCalendar normally removes the node on close; drop any leftover
        // so stale inline coordinates can never affect the new breakpoint.
        if (popover.isConnected) {
            popover.remove();
        }
        this._moreLinkAnchor = null;
        this.assertNoMobilePopover();
    },
};
