# TODO App Requirements (MVP)

Version: 0.6 / Updated: 2026-11-21

## 1. Overview

- **Purpose**: Organize the implemented features as requirements and complete the app as an MVP.
- **Audience**: A web app (Laravel 12 / Livewire) where logged-in users manage their own tasks.
- **Relation to the designs**: Screen appearance follows the designs created in Stitch. Where a design conflicts with this document, this document wins. The Stitch designs are dark-theme only; the light theme uses the same layout with different colors.
- **Definition of done**: All items in "8. Acceptance Criteria" are satisfied.

## 2. Functional Requirements

All features are implemented except the items in section 10 (Open Items). Screens must stay aligned with section 4.

| ID | Feature | Requirement |
|---|---|---|
| F-01 | Task CRUD | Tasks can be created, viewed, edited, and deleted. Adding and editing happen in a modal. |
| F-02 | Complete toggle | A round icon button in the list toggles complete/incomplete in one action. Completing records the completion time and immediately shows an "Undo" toast for about 5 seconds. |
| F-03 | Search | On the Tasks screen, tasks can be searched by keyword across title and description. |
| F-04 | Filters | Tasks can be filtered by status and priority. Links from the Dashboard can also narrow Tasks by due date and completion date through URL-only conditions (see 5.3 and 5.4). |
| F-05 | Sorting | Tasks can be sorted by deadline and by created date. The Sort control offers four options: deadline (soonest first / latest first) and created date (newest first / oldest first). |
| F-06 | List view | Tasks are shown as a list, 20 tasks per page, with a pager that shows the range and the total (for example, "Showing 1 to 20 of 93"). An empty state is shown when there are no tasks. |
| F-07 | Calendar view | Deadlines can be viewed in a month view and a week view. All-day tasks appear in the all-day slot in both the month and week views; tasks with a time appear in the time grid. |
| F-08 | Priority | Three levels can be set: Low / Medium / High. |
| F-09 | Status | Three values: To do / In progress / Done (see section 3). |
| F-10 | Deadline | A date and time can be set. A task can also be treated as an all-day task. |
| F-11 | Deadline notification | Deadlines are notified via Web Push. Notifications can be turned on and off on the Notification settings screen. Notification timing is deferred (see section 10). |
| F-12 | Dashboard | Shows summary cards and lists (see 4.6). |

## 3. Data Requirements

### Task fields

| Field | Type | Required | Notes |
|---|---|---|---|
| user_id | Foreign key | ✔ | Owner. Tasks are deleted when the user is deleted. |
| title | String (255) | ✔ | |
| description | Text | | Searchable. |
| priority | enum | ✔ | Low / Medium / High. Default: Medium. |
| status | enum | ✔ | To do / In progress / Done. Default: To do. |
| deadline | Datetime | | A task without a deadline is allowed. |
| is_all_day | Boolean | ✔ | Whether the task is an all-day task. Default: false. |
| completed_at | Datetime | | Completion time. Empty while incomplete. |
| deadline_notified_at | Datetime | | Prevents duplicate notifications. |

### Business rules

- **Completion**: Status "Done" and `completed_at` being set must always agree. Completing sets status to "Done" and `completed_at` to the current time. Un-completing sets status to "To do" and clears `completed_at`. The exception is "Undo" right after completing, which restores the exact previous state.
- **Overdue**: Not stored as a status. A task that is incomplete and whose deadline is before the current time is displayed as overdue.
- **All-day tasks**: Only the date is used. The task is on time until the end of that day (23:59:59).
- **Tasks without a deadline**: Not shown on the calendar. Handled normally on Tasks and the Dashboard.
- **Time zone**: One time zone is used across the whole app (Asia/Tokyo assumed).

## 4. Screen Requirements

### 4.1 Screens

| Screen (display name) | Role | Main elements |
|---|---|---|
| Dashboard | See what to do now | Summary cards, lists of overdue / today / upcoming tasks, priority breakdown |
| Tasks | View and operate on tasks | Search, filters, sorting, complete button, overdue banner |
| Calendar | See deadlines over time | Month/Week switch, filters, legend, click a task to open the edit modal |
| Notification settings | Notification preferences | Notifications on/off |
| Add / Edit (modal) | Create and edit tasks | Title, description, priority, status, deadline, all day, delete |

Tasks and Calendar are separate screens. Do not add an in-page switch between them.

### 4.2 Common layout

| Item | Desktop (1024px+) | Tablet (640–1023px) | Mobile (up to 639px) |
|---|---|---|---|
| Navigation | Fixed left sidebar | Drawer opened from a header button | Top header (menu, screen title, Add task) and a drawer |
| Header title | Screen title | App name / screen title | Screen title only |
| Dashboard | 4 summary cards in a row, 3 lists side by side | 2 cards per row, lists stacked | 2 cards per row, lists stacked |
| Tasks | Search, filters, and sorting at the top. Table layout | Fewer table columns | Card layout. Filters collapse behind a "Filters" button |
| Calendar | Full width. Month/Week views | Same as desktop | Dot-style month view (top) and the selected day's task list (bottom), as a split screen |
| Add / Edit modal | Centered dialog | Centered dialog | Full-screen |

**Navigation**

- Four items: Dashboard, Tasks, Calendar, Notification settings. The current screen is highlighted.
- A user menu (user name, log out) sits at the bottom.
- Do not keep starter-kit items (Counter, Repository, Documentation).
- Do not add decorative elements such as a PRO badge, section labels, or count badges.

### 4.3 Common display rules

- **Add button**: The accessible label is "Add task". It is in the header of every screen; on mobile, only the plus icon is visible.
- **Header title**: The shared header shows the screen title. On tablet it also shows the app name ("TaskFlow"); on mobile it shows only the screen title.
- **Search**: Only on the Tasks screen. The Calendar is narrowed with filters instead.
- **Time format**: Use the "10:00 AM" format everywhere.
- **First day of the week**: Sunday.
- **Public holidays**: Not shown in the MVP.
- **Priority colors**: High is orange, medium is blue, low is gray. In displays of task priority, status, and deadlines, red is reserved for overdue and is not used for anything else (for example, do not color Sunday dates red). Red may be used for destructive actions and failures, such as delete buttons and error messages.
- **Overdue display**: Shown in red. On Tasks: a red deadline and the word "Overdue". On the Calendar: a red ring on the dot and a red title. Do not add a warning icon to the day cell.
- **Where summaries live**: Counts and other summaries belong to the Dashboard. Do not duplicate them on Tasks or the Calendar.

### 4.4 Tasks

- Only when at least one task is overdue, show a thin one-line banner at the top of the screen (example: "93 overdue tasks" with a "Show overdue tasks" button). Do not show it on the Calendar.

| Column | Content | Notes |
|---|---|---|
| Complete button | A round icon button that toggles complete/incomplete | First column |
| Title | The title, with the description truncated to one line below it | Completed tasks use strikethrough. The description is shown on desktop only. |
| Priority | Low / Medium / High badge | Shown with both color and text |
| Status | To do / In progress / Done badge | |
| Deadline | With a time: "Nov 12, 6:00 PM". All-day: "Nov 12 (All day)". No deadline: "—" (formats are examples) | Overdue is emphasized in red |
| Actions | Delete icon | Delete asks for confirmation |

- Clicking a row opens the edit modal.
- The Status dropdown offers: All, Incomplete, Overdue, To do, In progress, Done. "Incomplete" and "Overdue" are derived filters (see 5.3 and 6.5). The options are not mutually exclusive; for example, an overdue task also appears under "To do" or "In progress".
- Created date and completed time are not shown as columns.
- On tablet, the one-line description is not shown.
- On mobile, replace the table with cards. Line 1: complete button and title. Line 2: priority, status, and deadline.
- The list shows 20 tasks per page. Below the list, show the current range and total (for example, "Showing 1 to 20 of 93") with previous/next and page controls. Changing the search, a filter, or the sorting returns to page 1.

### 4.5 Complete button

- A round icon button: an empty circle when incomplete, a filled color circle with a ✔ when complete.
- Set `aria-pressed` to expose the pressed state to screen readers, and extend the tap target around the icon.
- Right after completing, show a toast with the completed task's title and an "Undo" button for about 5 seconds. Do not dismiss it while a finger or the mouse is over it. Do not show it when a completion is reverted.
- Pressing "Undo" restores the status and completion time from before the task was completed.
- The toast has `role=status` so it is read aloud.

### 4.6 Dashboard

- **Summary cards**: The number of tasks that are overdue / due today / incomplete / completed this week.
- **Lists**: Overdue (oldest deadline first, up to 5), due today (by time), due within the next 7 days (soonest first, up to 5).
- **Breakdown**: The number of incomplete tasks per priority.
- **Layout (desktop)**: 4 summary cards in a row, then 3 lists side by side, then the breakdown.
- **Layout (tablet and mobile)**: 2 cards per row, lists stacked. The order is the same as desktop.
- Tapping a card or a list heading opens Tasks filtered by that condition (see 5.4).
- Clicking a task row in a list opens the edit modal without leaving the Dashboard (see 5.2). After saving, the Dashboard refreshes its summaries and lists. A row is not a link.
- When a list is empty, say so in words, for example "No overdue tasks".
- Highlight the overdue card in red only when at least one task is overdue.

### 4.7 Calendar

From top to bottom: toolbar (Previous / Today / Next, year and month, Jump to date, Month/Week switch), filter bar (Priority, Status, and a priority legend), the calendar itself, and a day list (mobile only). Treat the toolbar and filter bar as separate from the calendar itself, and show the loading overlay over the calendar only.

| Item | Desktop (1024px+) | Tablet (640–1023px) | Mobile (up to 639px) |
|---|---|---|---|
| Views | Month / Week | Month / Week | Month only (dot style) |
| Events in the month view | Priority dot, time, and title | Priority dot and title (no time) | Priority dot only |
| Days with many tasks | Collapse what does not fit into "+n more"; clicking opens a list popover | Same as desktop | Show as many dots as fit in the cell height, and show the rest as "+n more"; dots and the more link are visual only and open no popover or action menu, but tapping anywhere in the cell selects that day |
| Toolbar | One row | May wrap | Row 1: Previous / year and month / Next. Row 2: Today / Jump to date / Filters |
| Filter bar | Always visible | Always visible | Collapsed behind a "Filters" button |

**Display rules**

- Completed tasks are dimmed.
- Days of the previous and next month are dimmed to distinguish them from the current month.
- Clicking an event opens the edit modal. Clicking a date follows the existing implemented behavior. On mobile, month-cell dots and the `+n more` link are visual only; tapping anywhere in the day cell selects the day and shows its tasks in the list below the grid. The right-click context menu is not shown on mobile.
- Use the existing date jump as it is (also on mobile).
- On desktop and tablet, the month view fits the whole calendar in the viewport height. Divide the height below the header evenly by the number of week rows so that all cells have the same height.
- Set a minimum cell height for short viewports. When the height falls below it, allow the whole page to scroll. In the month view, do not create a second scroll area inside the calendar.
- The week view is tall because of its time axis, so scrolling inside the calendar is allowed. Keep the toolbar fixed.
- In the week view, show all-day tasks in an all-day slot above the time axis.

**Implemented extra features (keep them)**

- An event can be dragged to change its deadline (on touch, a long press of about 0.4 seconds starts the drag).
- Right-clicking an event opens a context menu (including delete).
- In the week view, dragging across a time range opens the create modal with that time as the deadline.
- Hovering an event shows a tooltip (title, deadline, priority, status). It is not shown on touch devices.
- A task that is due soon is shown with an amber border and time badge, and a task in progress is shown with a light-blue border. Both appear in the legend. The "due soon" threshold follows the implementation.

**Mobile day list**

- Split the screen height between the calendar on top and the day list below. The page itself does not scroll; only the list area scrolls inside. When the height is too small (for example, in landscape), drop the split and let the whole page scroll.
- Highlight the selected day's cell with a background color and a border. Select today when the screen opens.
- When the user moves to another month, clear the selection and show "Tap a date to see its tasks."
- Order: all-day tasks first, then by time, then by higher priority for the same time.
- A day with no tasks shows "No tasks for this day." and an add button that creates a task due on that day.
- The list reuses the mobile card component from Tasks. The complete button completes a task, and tapping a card opens the edit modal.

## 5. Screen Transitions and URLs

### 5.1 Routes

| Screen | URL | Access | Notes |
|---|---|---|---|
| Login / Register / Forgot password | `/login`, `/register`, `/forgot-password` | Guests only | Standard Laravel Breeze. Whether password reset exists is being checked (see section 10). |
| Root | `/` | Everyone | Redirects to `/dashboard` when logged in, and to `/login` otherwise. |
| Dashboard | `/dashboard` | Logged in | |
| Tasks | `/tasks` | Logged in | |
| Calendar | `/calendar` | Logged in | |
| Notification settings | `/settings/notifications` | Logged in | |
| Appearance | `/settings/appearance` | Logged in | Existing settings page. Hosts the theme switch (section 7). |
| Old URLs | `/todo-list` → `/tasks`, and `/todo-list?view=calendar` → `/calendar` | Everyone | Permanent redirect (301). Other query parameters are kept; `view=calendar` is dropped. |

Other existing settings pages (for example Profile and Password) are not covered by this document.

### 5.2 Transitions

Modals (create, edit, delete confirmation, error) have no URL of their own. They open on the current screen through Livewire events.

| Action | Result |
|---|---|
| Login succeeds | Go to the URL the user tried to open before logging in. If there was none, go to Dashboard. |
| Log out | Go to Login. |
| Click a sidebar item | Go to that screen. |
| Click "Add task" (header of every screen) | Stay on the current screen and open the create modal. |
| Click a task row (on Tasks or in a Dashboard list), or a calendar event | Stay on the current screen and open the edit modal. |
| Click a date on the Calendar | Open the create modal with that date as the deadline (already implemented). |
| Save, delete, or complete a task | Stay on the screen. Refresh the list, the calendar, and the summaries. |
| Click a Dashboard card or list heading | Open Tasks with the matching filter (see 5.4). |
| Click "Show overdue tasks" in the banner | Open `/tasks?status=overdue`. |

### 5.3 Screen state in the URL

The state of a screen is kept in the URL, so a reload or a bookmark restores it.

| Screen | Query parameters |
|---|---|
| Tasks | `q` (search text), `status`, `priority`, `sort`, `direction`, `page` |
| Calendar | `view` (`month` or `week`), `date` (`YYYY-MM-DD`), `priority`, `status` |

- Parameter values follow the existing enums (`TaskStatusFilter`, `TaskPriority`) where they exist. For sorting, `sort` is `deadline` or `created`, and `direction` is `asc` or `desc`. When `sort` is present and `direction` is omitted, `direction` is `asc`. The default sort is created date, newest first, and is represented by omitting both parameters. Every other Sort selection writes both parameters, and selecting the default option removes them.
- Changing the state (search, filters, sorting, paging, moving through the calendar) replaces the current history entry. It does not add a new one, so the browser back button returns to the previous screen.
- Moving to another screen adds a history entry as usual.
- On the Calendar, `date` is the first day of the displayed range: the 1st for the month view and Sunday for the week view, in the browser's time zone, because FullCalendar renders in that time zone. `view` is omitted for the month view, and `date` is omitted when the displayed range contains today, so `/calendar` always means the current month.
- An invalid value is ignored and replaced by the default. It never causes an error. For `page`, a non-positive or non-numeric value is page 1, and a page beyond the last page shows the last page.
- Tasks shows 20 tasks per page. Changing the search, a filter, or the sorting resets `page` to 1.
- Server-side boundaries (overdue, due today, next 7 days, this week) use the app time zone.
- `status=incomplete` means every task whose status is not Done, including overdue tasks and tasks without a deadline. It matches the Incomplete summary in 6.5.
- `status=overdue` means every task that is incomplete and whose deadline is before now. It matches the Overdue summary in 6.5.
- Both values are listed in the Status dropdown (see 4.4). As a general fallback, when `status` has a valid value that the Status dropdown does not list, Tasks shows a removable chip for it, so that the dropdown and the list never disagree.
- Tasks also accepts two URL-only conditions, used by Dashboard links:
  - `due`: `today` or `next7`
  - `completed`: `week`
- While one of these is active, Tasks shows a removable chip above the list (for example "Due today ×"). Removing the chip drops the parameter. The filter reset also clears them.

### 5.4 Dashboard links

| Dashboard item | Link |
|---|---|
| Overdue (card and list heading) | `/tasks?status=overdue` |
| Due today (card and list heading) | `/tasks?due=today` |
| Incomplete (card) | `/tasks?status=incomplete` |
| Completed this week (card) | `/tasks?status=done&completed=week` |
| Next 7 days (list heading) | `/tasks?due=next7` |

### 5.5 Access and errors

| Situation | Behavior |
|---|---|
| A guest opens a protected screen | Redirect to `/login`, then return to the requested URL after logging in. |
| A user acts on another user's task | 403. |
| A task ID does not exist | 404. |
| The session has expired (419) | Redirect to `/login` and show "Your session has expired. Please log in again." |
| A Livewire action fails on the server | Show the existing error modal. Do not lose the user's input. |

## 6. API and Internal Interfaces

### 6.1 Scope

This is a server-rendered Livewire app. The MVP has **no public JSON API for tasks**. The interfaces are: HTTP endpoints other than pages, Livewire actions, and Livewire events. The names in this section are proposals; where the existing implementation uses different names, keep the existing names and update this document.

### 6.2 HTTP endpoints (not pages)

| Method | Path | Purpose | Notes |
|---|---|---|---|
| POST | `/push/subscriptions` | Save a push subscription | Already implemented. Body: `endpoint`, `keys.p256dh`, `keys.auth`. Requires login and a CSRF token. |
| DELETE | `/push/subscriptions` | Remove a push subscription | Same as above. Check the existing implementation for the exact verb and body. |

### 6.3 Livewire actions

| Action | Input | Behavior and rules |
|---|---|---|
| Create / update task | `title`, `description`, `priority`, `status`, `deadline`, `is_all_day` | Validated as in the table below. `completed_at` is never accepted from the client. |
| Delete task | `id` | Runs after the confirmation dialog. |
| Toggle complete | `id` | When completing, return the previous `status` and `completed_at` so that Undo can restore them. |
| Undo | `id`, previous `status`, previous `completed_at` | Validate the values first (`status` must be a valid enum value; `completed_at` must be empty or a past datetime), then restore them. |
| Load calendar events | `start`, `end`, `priority`, `status` | Returns tasks with `deadline >= start` and `deadline < end` (`end` is exclusive). Only the logged-in user's tasks. |
| Reschedule by drag (Calendar) | `id`, new `start`, `allDay` | Updates the deadline. On failure, revert the event and show the error modal. |
| Toggle notifications | boolean | Saves the setting. Registering and removing the push subscription happens in the browser. |

Validation for create and update:

| Field | Rule |
|---|---|
| `title` | Required, up to 255 characters. |
| `description` | Optional. The maximum length follows the existing implementation. |
| `priority` | Required, a valid enum value. |
| `status` | Required, a valid enum value. |
| `deadline` | Optional datetime. |
| `is_all_day` | Boolean. When true, the deadline is a date only and is required. |

### 6.4 Time format

- A deadline with a time is an ISO 8601 string in the app time zone, with its offset.
- An all-day deadline is a date only (`YYYY-MM-DD`).
- Every calendar event also carries the full ISO deadline as `deadlineIso` in its extended properties, even when it is all-day (already implemented).

### 6.5 Dashboard definitions

The summaries are mutually exclusive, so a task is counted in only one of Overdue, Due today, and Next 7 days.

| Item | Condition |
|---|---|
| Overdue | Incomplete, and the deadline is before now. |
| Due today | Incomplete, and the deadline is from now until the end of today. |
| Next 7 days | Incomplete, and the deadline is from the start of tomorrow until the end of the day 7 days from today. |
| Completed this week | Completed from Sunday 00:00 of this week until now. |
| Incomplete | All incomplete tasks, including those without a deadline. |

An all-day task is on time until the end of its day, so an all-day task due today counts as Due today.

### 6.6 Events

Dispatch events with `->to(Component::class)` and receive them with `#[On]`, as the project convention requires.

| Event | Dispatched by | Received by | Content |
|---|---|---|---|
| `task-saved` | Add / Edit modal | Tasks, Calendar, Dashboard | Refresh the list, the calendar, and the summaries. |
| `task-deleted` | Delete | Same as above | Same as above. |
| `task-completed` | Complete button | Toast | The previous state, for Undo. |
| `open-task-modal` | Add task, a row, a date click | Task modal | An `id` (edit) or a default date (create). |

### 6.7 Security and errors

- Every action is authorized with `TaskPolicy` and the `$user->tasks()` scope.
- Endpoints that change data require login and a CSRF token.
- Concurrent edits follow "last write wins". Optimistic locking is out of scope.
- Errors follow 5.5.

## 7. Non-functional Requirements

### Authentication and authorization

- Registration and login use the standard Laravel Breeze flow. Whether password reset is implemented is being checked.
- Unauthenticated users cannot access any screen.
- Users can view, edit, and delete only their own tasks. Another user's tasks must be inaccessible both by direct URL and by Livewire update requests.
- Notification subscriptions are tied to the user.

### Responsive support

- Supported widths are **320px to 1440px**.
- Breakpoints: up to 639px (mobile), 640–1023px (tablet), 1024px and above (desktop).
- Above 1440px, center the content so the layout does not break.
- No horizontal scrolling. Dashboard, Tasks, and the modal are usable at every width.
- The mobile Calendar follows 4.7 (no week view).

### Notifications

- Do not send the same notification more than once for the same task.
- Do not notify for completed tasks or tasks without a deadline.
- Notification timing is deferred (see section 10).

### Theme

- The app supports three modes: System (follows the OS setting), Light, and Dark. The mode is switched in the existing "Appearance" setting.
- The default is System. The selection is saved and applied on later visits.
- Every screen (including the Calendar, the date picker, modals, and toasts) must work in both light and dark.
- Priority colors and the overdue red must stay distinguishable in both themes.
- Colors are defined as design tokens for both themes in `docs/design/DESIGN.md`.

### Display language

- All text shown on screen is English. This includes buttons, labels, messages, and date and time formats.

### Quality

- Empty, error, and loading states are shown.
- Main flows have tests. Authorization is covered first.

## 8. Acceptance Criteria

**Functionality**

- [ ] Tasks can be added, edited, and deleted, and input errors are shown on screen.
- [ ] The complete button updates status and completion time according to the rules in section 3, and "Undo" in the toast restores the previous state.
- [ ] Search (title and description), filters, and sorting (deadline and created date) work together and Tasks is narrowed correctly.
- [ ] All-day tasks and tasks with a time are handled correctly on Tasks, the Calendar, and in notifications.
- [ ] The Dashboard summaries and lists match what Tasks shows.

**Screens**

- [ ] The navigation has only four items, and Tasks and Calendar are separate screens.
- [ ] The overdue banner shows on Tasks only when at least one task is overdue, and never on the Calendar.
- [ ] The add button is labeled "Add task" and is in the header of every screen.
- [ ] Times use the "10:00 AM" format and weeks start on Sunday.
- [ ] In displays of priority, status, and deadlines, red is used only for overdue (delete and error UI excepted).

**Calendar**

- [ ] At standard desktop and tablet heights, the whole month view is visible without scrolling and all cells have the same height.
- [ ] Tasks that do not fit are shown as "+n more" and never overlap.
- [ ] Completed tasks are dimmed, days of the previous and next month are dimmed, and overdue tasks show a red ring on the dot.
- [ ] On mobile, the dot-style month view and the tap-a-date day list work.
- [ ] On mobile, the calendar does not scroll out of view when tapping dates one after another.
- [ ] In the week view, all-day tasks appear in the all-day slot.
- [ ] Drag-to-reschedule, the right-click menu, and drag-to-create in the week view still work.

**Authentication, authorization, and notifications**

- [ ] Unauthenticated users cannot access any screen, and a user cannot view, edit, or delete another user's tasks.
- [ ] Notifications can be turned on and off, the same notification is not sent twice, and completed or no-deadline tasks are not notified.

**Navigation and API**

- [ ] The old URLs (`/todo-list` and `/todo-list?view=calendar`) redirect to `/tasks` and `/calendar`, and other query parameters are kept.
- [ ] Reloading Tasks or the Calendar restores the search, filters, sorting, and calendar position from the URL, and changing them does not add history entries. The Calendar uses `view` and `date` to restore the month/week view and displayed period.
- [ ] Tasks shows 20 tasks per page, the pager shows the current range and total, `page` is restored on reload, and changing the search, filters, or sorting returns to page 1.
- [ ] Invalid URL values fall back to their defaults without an error, and a page beyond the last page shows the last page.
- [ ] Each Dashboard card and list heading opens Tasks with the matching filter, shows a removable chip for `due` and `completed`, and the list matches the Dashboard count.
- [ ] Acting on another user's task returns 403, an unknown task ID returns 404, and an expired session sends the user to Login with a message.
- [ ] "Undo" restores the exact previous status and completion time, and invalid previous values are rejected.
- [ ] Calendar loading treats the end of the range as exclusive, so a task is never shown in two ranges.
- [ ] The Dashboard counts follow the definitions in 6.5, and no task is counted in more than one of Overdue, Due today, and Next 7 days.
- [ ] The Sort control offers deadline and created date in both directions, and `sort` and `direction` in the URL match the selection.
- [ ] `status=incomplete` shows every task that is not Done, and its count matches the Incomplete card on the Dashboard.
- [ ] The Status dropdown lists All, Incomplete, Overdue, To do, In progress, and Done, and each option shows the matching tasks.
- [ ] Clicking a Dashboard list row opens the edit modal, and the Dashboard refreshes after saving.

**Theme**

- [ ] System, Light, and Dark can be selected, and the selection is kept on later visits.
- [ ] In both light and dark, every screen (including the Calendar, the date picker, and modals) is readable, and priority colors and the overdue red can be told apart.

**Responsive, language, and quality**

- [ ] At 320px, 768px, and 1440px, the main screens do not break and have no horizontal scrolling.
- [ ] All on-screen text is English, with no Japanese mixed in.
- [ ] Empty, error, and loading states are shown, and tests for main flows and authorization pass.

## 9. Out of Scope (not in the MVP)

- Tags
- Recurring tasks
- Email notifications
- Task sharing and team features
- Drag-and-drop reordering (of the Tasks list)
- Public-holiday display

## 10. Open Items

| Item | Status | To decide |
|---|---|---|
| Notification timing | Deferred (visual work comes first) | How long before the deadline to notify (minutes or hours), whether to notify more than once, and the reference time for all-day tasks |
| Password reset | Being checked | Whether it is implemented, and whether email can be sent |
| Calendar time zone | Known limitation | The calendar renders in the browser's time zone, while the server uses the app time zone. They match for users in Japan. Decide later whether to pass the app time zone to the calendar. |
