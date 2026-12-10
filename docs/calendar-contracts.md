# Calendar Contracts

This document records the observable contracts of the calendar screen. It
exists so that the PHP, Blade, JavaScript, CSS and Playwright layers can be
refactored independently without silently changing behavior. `docs/requirements.md`
is authoritative for product behavior; this file covers the implementation-level
interface between layers.

Rule: moving code between files is fine, but a change to any value listed here
must be intentional, covered by an updated test, and called out in the commit
message. Never relax an existing assertion to make a refactor pass.

## 1. Business invariants

- Task visibility and authorization go through `TaskQuery` and `TaskActions`;
  every action re-authorizes inside the action method (`app/AGENTS.md`).
- A calendar event source covers `start <= deadline < end`; `end` is exclusive.
  The server enforces a maximum range of 42 days plus a 48-hour DST buffer.
- `deadline` is an ISO instant with an offset for timed tasks and a date-only
  string (`YYYY-MM-DD`) for all-day tasks. Changes reset
  `deadline_notified_at`.
- URL state: `view` (`month`/`week`, omitted for month), `date` (first day of
  the displayed range, omitted when the range contains today), `priority`,
  `status`. Invalid values fall back to defaults; changes replace the history
  entry.

## 2. Livewire interface

| Direction | Name | Contract |
| --- | --- | --- |
| JS → PHP | `loadEvents(start, end)` | `start`/`end` are JS `toISOString()` values with exactly three fractional digits. |
| JS → PHP | `updateTaskDeadline(id, deadline, isAllDay)` | Date-only or full instant; failures revert the event and show the error modal. |
| JS → PHP | `toggleTaskCompletion(id)`, `deleteTask(id)` | Refresh the current range after mutation. |
| PHP → JS | `calendarEventsUpdated` | Full event array; JS replaces all event sources. |
| Event | `open-task-modal` | `{ taskId }` (edit) or `{ prefillDeadline }` (create). |
| Event | `task-saved`, `task-deleted` | Trigger a calendar reload. |
| Filters | `filters.priority`, `filters.taskStatus` | `wire:model.live` binding between `Calendar` and `CalendarView`. Search is not a calendar filter. |

Event names, payload keys and `#[On]` targets must not be renamed without
updating both sides and the tests that intercept Livewire requests.

## 3. DOM and class contracts

These IDs, attributes and generated classes are shared by Blade, JavaScript,
CSS and Playwright. Generated classes come from `options.js` content
callbacks; those callbacks must keep returning `{ html: ... }` (a plain string
is escaped and breaks CSS selectors).

- IDs: `#task-calendar`, `#calendar-container`, `#calendar-view-shell`,
  `#calendar-command-surface`, `#calendar-controls`.
- Alpine refs: `x-ref="datePicker"`, `x-ref="tableOverlay"`,
  `x-ref="contextMenu"`, `x-ref="contextMenuFirstAction"`.
- Data attributes: `data-calendar-nav`, `data-calendar-view`,
  `data-calendar-period`, `data-calendar-toolbar-date`,
  `data-calendar-filter-bar`, `data-calendar-filter-toggle`,
  `data-calendar-day-*`, `data-date` (on FullCalendar cells and timegrid
  columns), `data-period` (on the no-events overlay).
- JS-written classes: `.fc-day-selected` (on the cell element itself),
  `.fc-custom-event`, `.fc-dot-event`, `.fc-priority-dot`, `.fc-priority-band`,
  `.fc-event-time-value`, `.fc-event-actions-trigger`,
  `.fc-status--overdue|due-soon|in-progress`, `.fc-event-completed`,
  `.fc-more-link-label`, `.fc-no-events-overlay__title|__sub`,
  `.fc-view-harness-passive`, `.fc-popover`.
- CSS custom properties written by JS: `--fc-header-height` on the calendar
  layout element; read by `calendar.css` for popover/overlay offsets.

Prefer stable `data-*` and roles in new tests; do not add `data-testid`.

## 4. Debug hooks used by E2E

`calendar-lifecycle.spec.ts` and `calendar-search.spec.ts` assert internal
listener/request behavior through hooks installed with `page.addInitScript`.
Renaming or changing their semantics is a behavior change, not cleanup.

- `window.__tooltipMedia.listenerCount` — media-query listener add/remove.
- `window.__calendarMouseDownStats` — expects capture-phase `mousedown` on
  `#task-calendar` with `{ added: 2, removed: 1 }` and `active.size` 1 → 0.
- `window.__calendarCommits` — captures Livewire commit payloads for filter
  updates.
- `HTMLElement._tippy` — tooltip presence is asserted directly.

## 5. Layout constants and pinned values

| Value | Where | Notes |
| --- | --- | --- |
| `MOBILE_CALENDAR_MAX_WIDTH = 639` | `options.js` / `calendar.css` / `playwright.config.ts` | Mobile/tablet boundary. |
| `MOBILE_DOT_MAX_EVENTS = 3` | `options.js` / `calendar.css` / mobile daily-list spec | Dots shown before `+n more`. |
| `eventMinHeight: 22` | `options.js` / `calendar.css` | Chip row height; 22px badge CSS. |
| 42 days + 48h | `CalendarView.php` | Range ceiling and DST buffer. |
| 400 ms long press, 5-minute snap | `options.js` | Touch drag activation and week snap. |
| 200 ms loading delay | `calendar.js` / `loading-state.js` | Delayed spinner. |
| 88 / 70 / 48 px | `calendar.css` | Month cell min-height tiers. |
| 320–1440 px | `docs/requirements.md` | Supported widths; baseline widths are 320/375/390/480/640. |

Keep the JS and CSS copies in sync. CSS sizes live in the `--calendar-*`
custom properties on `#calendar-container`; status tones live in
`--cal-status-*` on `#task-calendar`. All mobile rules stay in the single
`@media (max-width: 639px)` block at the end of `calendar.css`. If a constant
moves to a shared source, update every consumer and the corresponding test in
the same commit.

## 6. Time, fixtures and screenshots

- Node unit tests and Playwright (except the DST spec) are pinned to
  `America/Los_Angeles`; `calendar-dst-range.spec.ts` uses `Europe/Berlin`.
  Do not change pins to fit a local timezone.
- Touch/gesture specs must run on the real clock; pinning the clock stops
  long-press timers. Other specs pin dates with `page.clock.install`.
- Per-test fixtures use `seedAndOpenCalendar()` and the `/testing/seed`
  endpoint. Spec-user fixtures derive the account from the spec filename and
  must exist in `E2ESeeder::SPEC_SLUGS` before the spec is renamed.
- Screenshot baselines are keyed by the filename `calendar-screenshots.spec.ts`
  and the chromium/darwin platform. Renaming that spec or changing visual
  state requires an intentional baseline refresh.
- Time-dependent expectations (`"8:30 AM"`, `"11:30 PM"`, exact ISO payloads,
  geometry tolerances of 1–3 px, min widths 40/49/74/75/90/95/125) are frozen
  contracts.
