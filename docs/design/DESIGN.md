# Design System (as implemented)

This document records the design system **as it is implemented today**. Every
color, font, size, and spacing value is traced to the source code with a
`path:line` reference. Values that are not defined in the code are marked
**TBD**.

Known conflicts with `docs/requirements.md` (§4.3 and related display rules)
are listed in section 7 and remain **pending** — the implementation was not
changed for this document.

The light theme is **implemented** in section 9, per
`docs/requirements.md` §7 and §10 (v0.6).

Sources read (read-only scope):

- `resources/css/` (`app.css`, `calendar.css`, `flatpickr-theme.css`)
- `resources/views/components/` (layouts and feature components)
- `resources/js/calendar/` (files that style FullCalendar)

---

## 1. Theme overview

| Aspect | Value | Source |
| --- | --- | --- |
| Dark/light handling | Runtime System/Light/Dark switch via Flux's appearance API (`@fluxAppearance` + `$flux.appearance`); `.dark` is toggled on `<html>`, no screen hardcodes it | `resources/views/partials/head.blade.php:18`, `resources/views/livewire/settings/appearance.blade.php:13-17` |
| Dark variant | `@custom-variant dark (&:where(.dark, .dark *))` (class-based dark mode) | `resources/css/app.css:11` |
| Body background | `min-h-screen bg-white dark:bg-zinc-800` | `resources/views/components/layouts/app/sidebar.blade.php:10` |
| Base palette | Zinc scale, re-declared in `@theme` (see §2.1); neutral, slate, sky, red, amber used ad hoc | `resources/css/app.css:20-30` |
| Accent | `--color-accent: var(--color-neutral-800)`, `--color-accent-content: var(--color-neutral-800)`, `--color-accent-foreground: var(--color-white)`; in `.dark` they flip to white / white / neutral-800 | `resources/css/app.css:32-34`, `resources/css/app.css:37-43` |
| Flux UI theme | Flux 2 (free edition) stylesheet imported first among vendor imports; Flux components derive their palette from the Tailwind `@theme` tokens | `resources/css/app.css:2`; Flux internals TBD (vendor CSS, out of scope) |
| Custom breakpoint | `--breakpoint-calendar-wide: 90rem` (= 1440px), used by the calendar toolbar | `resources/css/app.css:18`, `resources/views/components/calendar/toolbar.blade.php:36` |
| Global border color | Preflight override: default border color is `var(--color-gray-200, currentColor)` | `resources/css/app.css:45-53` |
| Font loading | **TBD** (loaded outside the read scope, e.g. `partials.head` / Vite) | — |

---

## 2. Colors

### 2.1 Tailwind theme tokens (`@theme`, `resources/css/app.css:20-30`)

| Token | Value |
| --- | --- |
| `--color-zinc-50` | `#fafafa` |
| `--color-zinc-100` | `#f5f5f5` |
| `--color-zinc-200` | `#e5e5e5` |
| `--color-zinc-300` | `#d4d4d4` |
| `--color-zinc-400` | `#a3a3a3` |
| `--color-zinc-500` | `#737373` |
| `--color-zinc-600` | `#525252` |
| `--color-zinc-700` | `#404040` |
| `--color-zinc-800` | `#262626` |
| `--color-zinc-900` | `#171717` |
| `--color-zinc-950` | `#0a0a0a` |

(`resources/css/app.css:20-30`) Neutral, slate, sky, red, and amber are used as
stock Tailwind classes (no `@theme` override).

### 2.2 Role map (app chrome)

| Role | Value | Where used | Source |
| --- | --- | --- | --- |
| Page background | `bg-white dark:bg-zinc-800` | `<body>` | `resources/views/components/layouts/app/sidebar.blade.php:6` |
| Sidebar / header surface | `bg-zinc-50 dark:bg-zinc-900`, border `border-zinc-200 dark:border-zinc-700` | `flux:sidebar`, `flux:header` | `resources/views/components/layouts/app/sidebar.blade.php:7`, `resources/views/components/layouts/app/header.blade.php:7` |
| Panel / card surface | `border border-zinc-700 bg-zinc-800/90`, text `text-zinc-100` | Calendar toolbar, mobile daily list | `resources/views/components/calendar/toolbar.blade.php:30`, `resources/views/components/calendar/daily-list.blade.php:11` |
| Inset surface (toggle, picker, filter button) | `border-zinc-700/70 bg-zinc-900/90` | View toggle, date picker, filter button | `resources/views/components/calendar/toolbar.blade.php:85,137`, `resources/views/components/calendar/date-picker.blade.php:7` |
| Active toggle surface | `bg-zinc-700` | Month/Week active state | `resources/views/components/calendar/toolbar.blade.php:93` |
| Popover surface | `border border-zinc-700 bg-zinc-800` (bottom sheet below md, dropdown panel md+) | Filter popover | `resources/views/components/calendar/toolbar.blade.php:147` |
| Context menu surface | `border-zinc-700 bg-zinc-800 text-zinc-100` | Event context menu | `resources/views/components/calendar/context-menu.blade.php:7` |
| Text (primary) | `text-zinc-100` | Bars, lists, menus | `resources/views/components/calendar/toolbar.blade.php:30`, `resources/views/components/calendar/daily-list.blade.php:11` |
| Text (secondary/muted) | `text-zinc-300`, `text-zinc-400`, `text-zinc-500` | Legend text, icons, descriptions, completed rows | `resources/views/components/calendar/legend.blade.php:8`, `resources/views/components/calendar/priority-filter.blade.php:4`, `resources/views/components/tasks/task.blade.php:10`, `resources/views/components/calendar/daily-list.blade.php:44-46` |
| Accent | `bg-accent-content text-accent-foreground` (neutral-800 / white, see §1) | App logo tile | `resources/views/components/app-logo.blade.php:1` |
| Avatar | `bg-neutral-200 text-black dark:bg-neutral-700 dark:text-white` | Profile avatar | `resources/views/components/layouts/app/sidebar.blade.php:38` |
| Focus/selected accent (interactive) | `outline-sky-500`, `focus-within:border-sky-500 focus-within:ring-1 ring-sky-500` | Toolbar buttons, daily list rows, date picker | `resources/views/components/calendar/toolbar.blade.php:43,52,60,95,111,137`, `resources/views/components/calendar/daily-list.blade.php:31`, `resources/views/components/calendar/date-picker.blade.php:7` |
| CTA (create in empty state) | `border-sky-500/60 bg-sky-500/10 text-sky-300 hover:bg-sky-500/20` | "Add task" in the daily list empty state | `resources/views/components/calendar/daily-list.blade.php:66` |
| Danger | `bg-red-50 text-red-600 dark:bg-red-950/30 dark:text-red-400` (icon), `bg-red-950/30 text-red-400` (icon), `text-red-400` (menu item), Flux `color="red"` button | Delete modal, error modal, context menu, row delete button | `resources/views/components/calendar/delete-modal.blade.php:7`, `resources/views/components/calendar/error-modal.blade.php:4`, `resources/views/components/calendar/context-menu.blade.php:21`, `resources/views/components/tasks/task.blade.php:75` |
| Danger button | `flux:button variant="danger"` (internal palette TBD, vendor Flux CSS) | Delete modal confirm | `resources/views/components/calendar/delete-modal.blade.php:30-33` |
| Overlay | `bg-zinc-900/60` | Loading overlay | `resources/views/components/calendar/loading-spinner.blade.php:2` |
| Empty state | `border-dashed border-zinc-700 text-zinc-400`; `bg-zinc-800/90 text-zinc-300` (+ icon stroke `#71717a`) | "No tasks found"; unsupported-screen card | `resources/views/components/tasks/task-not-found.blade.php:2`, `resources/views/components/calendar/unsupported.blade.php:2-4` |
| Info text | `text-slate-900 dark:text-white` / `text-slate-500 dark:text-slate-400`, divider `border-slate-100 dark:border-slate-800` | Delete modal text/footer (slate, not zinc) | `resources/views/components/calendar/delete-modal.blade.php:16,19,26` |

### 2.3 FullCalendar dark skin (`#task-calendar`, `resources/css/calendar.css`)

| Role | Value | Source |
| --- | --- | --- |
| Calendar panel background | `rgba(38, 38, 38, 0.9)` (≈ zinc-800/90) | `resources/css/calendar.css:7,34,608,698,723` |
| Event chip fill | `rgba(39, 39, 42, 0.92) !important` (≈ zinc-800/90, beats FullCalendar's inline style) | `resources/css/calendar.css:225` |
| Event chip border | `rgba(148, 163, 184, 0.22) !important` (≈ slate-400/22) | `resources/css/calendar.css:226` |
| Week-grid border | `--fc-border-color: rgba(148, 163, 184, 0.16)` | `resources/css/calendar.css:694` |
| Grid text | `#e2e8f0` (slate-200) — dates, chip titles; `#cbd5e1` (slate-300) — weekday header, "+N more" links, popover text; `#94a3b8` (slate-400) — hour slot labels | `resources/css/calendar.css:8,27,35,152,443,609,702,725,765` |
| Neutral muted text | `#a1a1aa` (zinc-400) | No-events overlay subtitle | `resources/css/calendar.css:771` |
| Today wash | `rgba(56, 189, 248, 0.08)` (sky-500/8) — day cell + weekday header | `resources/css/calendar.css:194-198,713-717` |
| Today date number | `#7dd3fc` (sky-300), weight 700 | `resources/css/calendar.css:201-204` |
| Selected day (mobile) | `rgba(56, 189, 248, 0.16)` fill + inset ring `rgba(56, 189, 248, 0.75)` | `resources/css/calendar.css:210-213` |
| Current-time indicator | `--fc-now-indicator-color: rgba(56, 189, 248, 0.8)` | `resources/css/calendar.css:16` |
| Weekend tint | `rgba(148, 163, 184, 0.05)` (slate-400/5) | `resources/css/calendar.css:189-192,708-711` |
| "Today" default tint | `--fc-today-bg-color: transparent` (today styled explicitly above) | `resources/css/calendar.css:13` |
| No-events overlay | background `rgba(9, 9, 11, 0.6)` (zinc-950/60); icon circle `rgba(148,163,184,0.1)` fill, `rgba(148,163,184,0.25)` border | `resources/css/calendar.css:743,754-755` |
| Status ring — In progress | `#0369a1` (sky-700), month: border / week: inset box-shadow | `resources/css/calendar.css:373-375,389-391` |
| Status ring — Due soon | `#d97706` (amber-600) | `resources/css/calendar.css:377-379,393-395` |
| Status ring — Overdue | `#b91c1c` (red-700) | `resources/css/calendar.css:381-383,397-399` |
| Status ring — Completed/others | `#64748b` (slate-500) | `resources/css/calendar.css:385-387,401-403` |
| Time badge — Overdue | background `#b91c1c`, white text | `resources/css/calendar.css:341-350` |
| Time badge — Due soon | background `#d97706`, white text | `resources/css/calendar.css:341-346,352-354` |

### 2.4 flatpickr date-picker theme (`resources/css/flatpickr-theme.css`)

| Role | Value | Source |
| --- | --- | --- |
| Panel | background `rgba(38, 38, 38, 0.9)` (comment: `bg-zinc-800/90`), border `var(--color-zinc-700)`, radius `0.75rem` | `resources/css/flatpickr-theme.css:15-20` |
| Month/nav text | `var(--color-zinc-100)`, hover `var(--color-zinc-300)` | `resources/css/flatpickr-theme.css:28-37,39-46` |
| Day text | `rgba(245, 245, 245, 0.9)`; weekday header `rgba(245, 245, 245, 0.7)`; disabled/out-of-month `rgba(245, 245, 245, 0.3)` | `resources/css/flatpickr-theme.css:49-51,70-77,96-100` |
| Hover | `var(--color-zinc-700)` background/border | `resources/css/flatpickr-theme.css:53-57,83-87` |
| Selected | `rgb(2, 132, 199)` (sky-600-ish, comment says sky-500 `rgb(14,165,233)` matches the focus ring), text `var(--color-zinc-100)` | `resources/css/flatpickr-theme.css:59-63,89-94` |
| Today | border `var(--color-zinc-500)` | `resources/css/flatpickr-theme.css:79-81` |

---

## 3. Typography

### 3.1 Font families

| Family | Stack | Source |
| --- | --- | --- |
| Sans (only family in use) | `"Instrument Sans", ui-sans-serif, system-ui, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji"` | `resources/css/app.css:14-17` |

Font file loading (where "Instrument Sans" comes from): **TBD** (outside the
read scope).

### 3.2 Sizes and weights (as used in markup)

| Context | Size / weight | Source |
| --- | --- | --- |
| Period title | `text-base md:text-xl`, `font-semibold` | `resources/views/components/calendar/toolbar.blade.php:77` |
| Toolbar buttons (Today, toggle, Filter) | `text-xs` → `md:text-sm`, `font-medium` | `resources/views/components/calendar/toolbar.blade.php:60,95,137` |
| Calendar legend / filter labels | `text-xs` | `resources/views/components/calendar/legend.blade.php:8`, `resources/views/components/calendar/priority-filter.blade.php:9` |
| Daily list | heading `text-xs font-medium`; time `text-xs tabular-nums`; title `text-sm font-medium` | `resources/views/components/calendar/daily-list.blade.php:16,39,43` |
| Task list row | `text-sm` grid; description `text-zinc-400`; priority chip `text-xs font-semibold` | `resources/views/components/tasks/task.blade.php:2,10,16` |
| Task list group heading | `flux:heading size="md"` | `resources/views/components/tasks/task-item.blade.php:4` |
| Delete modal | `flux:heading size="lg"`; body `flux:text size="sm"` | `resources/views/components/calendar/delete-modal.blade.php:16,19` |
| Event chip time | `0.75rem`, weight normal, `line-height: 1` (week view) | `resources/css/calendar.css:318-325,554-562` |
| Event chip title | `0.85rem`, weight 600, `line-height: 1` | `resources/css/calendar.css:327-335` |
| "+N more" week badge | `0.75rem` | `resources/css/calendar.css:671-679` |
| No-events overlay | title `0.875rem` / 500; subtitle `0.75rem` | `resources/css/calendar.css:762-773` |
| Flux component typography (headings, inputs, buttons) | **TBD** (vendor `flux.css`, out of scope) | — |

---

## 4. Spacing and radius

### 4.1 Spacing actually used in bars, cards, and modals

| Context | Values | Source |
| --- | --- | --- |
| Calendar toolbar bar | `px-2 py-2 gap-x-2 gap-y-2` (md: `gap-x-3 md:gap-y-2`) | `resources/views/components/calendar/toolbar.blade.php:30` |
| Filter popover panel | `p-3`; legend→filters divider `mt-3 border-t pt-3` | `resources/views/components/calendar/toolbar.blade.php:147,151` |
| Calendar icon buttons | `size-8` → `md:size-9`; Today `h-8 px-2.5` → `md:h-9`; filter button `h-8 px-2.5` → `md:h-9` | `resources/views/components/calendar/toolbar.blade.php:43,60,137` |
| Calendar filter controls (≥640px) | selects `sm:min-w-[6rem] lg:min-w-[6.5rem]` + `sm:gap-1`; Clear Filters `sm:h-7 sm:px-2`, icon-only with `aria-label`; filter bar `gap-x-2` / `sm:px-2 md:px-2.5`; legend capped at `sm:max-w-[17.5rem]` below md | `resources/views/components/calendar/{priority-filter,status-filter,clear-filters,legend}.blade.php`, `resources/views/livewire/calendar-view.blade.php` |
| View toggle buttons | `px-2.5 py-1` → `md:px-3 md:py-1.5`, wrapper `p-0.5` | `resources/views/components/calendar/toolbar.blade.php:85,95` |
| Date picker wrapper | `px-1.5 py-2` → `md:h-9`; input `h-7 w-[6.5rem]` → `md:w-32` | `resources/views/components/calendar/date-picker.blade.php:7,14` |
| Panels/cards | daily list `mt-3 … p-3`; unsupported card `p-8` | `resources/views/components/calendar/daily-list.blade.php:11`, `resources/views/components/calendar/unsupported.blade.php:2` |
| Daily list rows | `px-1.5 py-1.5`, dot/title gap `gap-2` | `resources/views/components/calendar/daily-list.blade.php:31` |
| Context menu | wrapper `py-1`, items `px-3 py-2` | `resources/views/components/calendar/context-menu.blade.php:7,10` |
| Modals | delete: `p-6 gap-y-5` (footer `pt-2`, icon gap `gap-x-4`); error: `space-y-6` | `resources/views/components/calendar/delete-modal.blade.php:2,4,26`, `resources/views/components/calendar/error-modal.blade.php:2` |
| Task list row grid | `grid-cols-5 gap-2` | `resources/views/components/tasks/task.blade.php:2` |
| Settings layout | nav column `md:w-[220px] me-10`; content `mt-5 max-w-lg` | `resources/views/components/settings/layout.blade.php:2,17` |

### 4.2 Radius scale

| Radius | Used by | Source |
| --- | --- | --- |
| `rounded-lg` (0.5rem) | Toolbar bar, filter popover, context menu, daily-list panel, date-picker wrapper | `resources/views/components/calendar/toolbar.blade.php:30,147`, `resources/views/components/calendar/context-menu.blade.php:7`, `resources/views/components/calendar/daily-list.blade.php:11`, `resources/views/components/calendar/date-picker.blade.php:7` |
| `rounded-md` (0.375rem) | Nav/toggle/filter buttons, daily-list rows, clear-filters button, task priority chip, logo tile, "No tasks found" card | `resources/views/components/calendar/toolbar.blade.php:43,60,95,137`, `resources/views/components/calendar/daily-list.blade.php:31`, `resources/views/components/calendar/clear-filters.blade.php:7`, `resources/views/components/tasks/task.blade.php:16`, `resources/views/components/app-logo.blade.php:1`, `resources/views/components/tasks/task-not-found.blade.php:2` |
| `rounded-[0.3rem]` | View-toggle buttons (month/week) | `resources/views/components/calendar/toolbar.blade.php:95,111` |
| `0.2rem` | Event time badge, event ⋮ trigger | `resources/css/calendar.css:251,344` |
| `0.25rem` | Week-view "+N more" badge | `resources/css/calendar.css:664` |
| `0.125rem` (left side only) | Priority band on chips | `resources/css/calendar.css:308` |
| `rounded-xl` (0.75rem) | Unsupported-screen card; flatpickr panel (`border-radius: 0.75rem`) | `resources/views/components/calendar/unsupported.blade.php:2`, `resources/css/flatpickr-theme.css:19` |
| `rounded-full` | Priority dots, spinner, icon circles, legend swatches (`rounded-full` for priority, `rounded-[2px]` for status) | `resources/css/calendar.css:99`, `resources/views/components/calendar/loading-spinner.blade.php:3`, `resources/views/components/calendar/delete-modal.blade.php:7`, `resources/views/components/calendar/legend.blade.php:12-40` |
| Legacy alias `rounded` | Task list group heading (v3 alias, see `resources/views/AGENTS.md`) | `resources/views/components/tasks/task-item.blade.php:4` |

### 4.3 Calendar sizing (owned by CSS/JS, not by the spacing scale)

| Value | Meaning | Source |
| --- | --- | --- |
| Flex remainder of the viewport | Calendar container fills the space below the page header, toolbar, and always-visible filter bar (≥640px wide) at every height; below 640px wide it is `height: auto` | `resources/views/livewire/calendar-view.blade.php:3-52`, `resources/css/calendar.css:51-105,121-137` |
| `88px` / `70px` / `48px` / `104px` | Month day-frame minimum tiers (≥800px tall / 650–799px / 500–649px, ≥640px wide) and the mobile calibration (≤639px wide) | `resources/css/calendar.css:51-105,135-137` |
| `22px` | Week-view chip min height (`eventMinHeight`) | `resources/js/calendar/options.js:315` |
| `3px` | Priority band width | `resources/css/calendar.css:302-309` |
| `8px` | Mobile priority dot diameter | `resources/css/calendar.css:96-101` |
| `1.25rem` / `1rem` | Event ⋮ trigger size (shared / week view) | `resources/css/calendar.css:242-258,569-581` |

---

## 5. Components

### 5.1 Buttons

| Button | Classes / component | Source |
| --- | --- | --- |
| Create Task (list screen) | `flux:button icon="plus-circle"` (default variant) | `resources/views/components/tasks/create-button.blade.php:6` |
| Row icon actions | `flux:button size="xs" variant="ghost"` (check-circle / arrow-path / pencil), trash uses `color="red"` | `resources/views/components/tasks/task.blade.php:46-79` |
| Pagination (Tasks) | Range text `text-sm text-zinc-500 dark:text-zinc-400`; buttons `rounded-md border border-zinc-200 bg-white px-3 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800/90 dark:text-zinc-200 dark:hover:bg-zinc-700/60`; active `border-zinc-700 bg-zinc-700 text-zinc-100`; focus `outline-sky-500` | `resources/views/livewire/task-pagination.blade.php` |
| Modal footer buttons | `flux:button size="sm" variant="subtle"` (Cancel), `size="sm" variant="danger" shadow-sm` (Delete); error modal uses `variant="primary"` | `resources/views/components/calendar/delete-modal.blade.php:27-33`, `resources/views/components/calendar/error-modal.blade.php:18-20` |
| Calendar nav (prev/next/Today) | Custom buttons: `rounded-md text-zinc-400 transition hover:bg-zinc-700/70 hover:text-zinc-100 focus-visible:outline-2 focus-visible:outline-sky-500` | `resources/views/components/calendar/toolbar.blade.php:38-63` |
| View toggle (Month/Week) | Pill group `rounded-md border-zinc-700/70 bg-zinc-900/90 p-0.5`; buttons `rounded-[0.3rem] px-2.5 py-1 text-xs font-medium`; active `bg-zinc-700 text-zinc-100 shadow-sm`, inactive `text-zinc-400 hover:text-zinc-200` | `resources/views/components/calendar/toolbar.blade.php:82-115` |
| Filter toggle | `rounded-md border-zinc-700/70 bg-zinc-900/90 px-2.5 text-xs text-zinc-300 hover:border-zinc-600 hover:text-zinc-100` | `resources/views/components/calendar/toolbar.blade.php:131-141` |
| Clear Filters | `rounded-md border-zinc-600 bg-zinc-800/70 px-3 text-xs text-zinc-300 hover:border-zinc-500 hover:bg-zinc-700/70 hover:text-zinc-100` | `resources/views/components/calendar/clear-filters.blade.php:7` |
| Add task (daily list empty state) | `rounded-md border-sky-500/60 bg-sky-500/10 px-3 text-xs font-medium text-sky-300 hover:bg-sky-500/20` | `resources/views/components/calendar/daily-list.blade.php:62-70` |
| Daily list row (tap target) | `rounded-md px-1.5 py-1.5 hover:bg-zinc-700/60 focus-visible:outline-2 focus-visible:outline-sky-500` | `resources/views/components/calendar/daily-list.blade.php:28-49` |

### 5.2 Inputs

| Input | Classes / component | Source |
| --- | --- | --- |
| Priority / Status filters | `flux:select size="sm" class="min-w-0 flex-1 text-xs"` + `flux:icon size-4 text-zinc-400` | `resources/views/components/calendar/priority-filter.blade.php:2-15`, `resources/views/components/calendar/status-filter.blade.php:2-15` |
| Jump-to-date input | Native `<input>` inside a bordered wrapper (`rounded-lg border-zinc-700/70 bg-zinc-900/90`); input itself `border-0 bg-transparent text-xs text-zinc-100 outline-none`; wrapper `focus-within:border-sky-500 focus-within:ring-1 ring-sky-500`; flatpickr (dark skin, §2.4) | `resources/views/components/calendar/date-picker.blade.php:7-18`, `resources/css/flatpickr-theme.css:1-100` |
| Flux fields (global) | `[data-flux-field]` grid; label `mb-0! leading-tight!`; focus: `ring-2 ring-accent ring-offset-2 ring-offset-accent-foreground` | `resources/css/app.css:55-67` |
| Other Flux inputs (`flux:input`, `flux:textarea`, `flux:checkbox`, …) | **TBD** — used in modals outside the read scope | — |

### 5.3 Badges

| Badge | Classes / component | Source |
| --- | --- | --- |
| Status badge | `flux:badge size="sm" variant="subtle" :color="$badge['color']"` — color values come from the presenter (**TBD**) | `resources/views/components/tasks/task.blade.php:32-40` |
| Priority (task list) | Text-only chip: `rounded-md bg-zinc-700 px-2 py-1 text-xs font-semibold` (no per-priority color in the template) | `resources/views/components/tasks/task.blade.php:15-19` |
| Legend swatches — priority | `h-3 w-1 rounded-full bg-priority-high` / `bg-priority-medium` / `bg-priority-low` (from the `--color-priority-*` tokens, §7.1) | `resources/views/components/calendar/legend.blade.php` |
| Legend swatches — status | `h-2.5 w-2.5 rounded-[2px] border` sky-700 / red-700 / amber-600 / slate-500 on `bg-zinc-800/90` | `resources/views/components/calendar/legend.blade.php:28-42` |

### 5.4 Cards / list rows

| Card | Classes | Source |
| --- | --- | --- |
| Task row | Wrapper classes from `$presenter->rowClasses()` (**TBD**, `app/Presenters/` out of scope); inner `grid grid-cols-5 gap-2 text-sm`; row actions `opacity-70 hover:opacity-100` | `resources/views/components/tasks/task.blade.php:1,2,44` |
| Task group heading | `bg-zinc-600 text-white rounded text-center px-2 py-1` | `resources/views/components/tasks/task-item.blade.php:4-6` |
| Daily list panel | `mt-3 rounded-lg border-zinc-700 bg-zinc-800/90 p-3 text-zinc-100` | `resources/views/components/calendar/daily-list.blade.php:7-11` |
| "No tasks found" | `rounded-md border-dashed border-zinc-700 py-12 text-center text-zinc-400` | `resources/views/components/tasks/task-not-found.blade.php:2` |
| Unsupported screen | `rounded-xl bg-zinc-800/90 p-8 text-center text-zinc-300 xl:hidden` (calendar requires ≥1280px; mobile shows this card) | `resources/views/components/calendar/unsupported.blade.php:1-12` |

### 5.5 Modals

| Modal | Structure / classes | Source |
| --- | --- | --- |
| Delete confirmation (`flux:modal name="confirm"`) | `max-w-md p-6 gap-y-5`; red circle icon `h-10 w-10 rounded-full bg-red-50 text-red-600 dark:bg-red-950/30 dark:text-red-400`; footer right-aligned `border-t border-slate-100 dark:border-slate-800 pt-2`; Cancel = `subtle`, Delete = `danger` | `resources/views/components/calendar/delete-modal.blade.php:1-35` |
| Error modal (`flux:modal name="error-notification" class="md:w-md"`) | icon circle `size-10 rounded-full bg-red-950/30 text-red-400`; message `text-zinc-400`; Close = `primary` | `resources/views/components/calendar/error-modal.blade.php:1-23` |
| Task add/edit modal | Not in the read scope — **TBD** | — |
| Mobile full-screen behavior | Owned by Flux internals — **TBD** | — |
| Event context menu (not a modal) | Fixed overlay `z-[10000]` (beats FullCalendar's `.fc-popover` z-index 9999), `w-44 rounded-lg border-zinc-700 bg-zinc-800 py-1 text-sm shadow-lg`; items `px-3 py-2 hover:bg-zinc-700`; delete item `text-red-400`; positioned via Alpine `x-bind:style` | `resources/views/components/calendar/context-menu.blade.php:1-8,9-25` |

### 5.6 Sidebar & header (app chrome)

| Part | Classes / component | Source |
| --- | --- | --- |
| Desktop sidebar | `flux:sidebar sticky stashable` + `border-e border-zinc-200 bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900` | `resources/views/components/layouts/app/sidebar.blade.php:7` |
| Navigation items | `flux:navlist variant="outline"` with group heading ("Platform") | `resources/views/components/layouts/app/sidebar.blade.php:14-20` |
| User menu | `flux:profile` inside `flux:dropdown` + `flux:menu class="w-[220px]"`; avatar tile `h-8 w-8 rounded-lg bg-neutral-200 text-black dark:bg-neutral-700 dark:text-white` | `resources/views/components/layouts/app/sidebar.blade.php:25-67,36-42` |
| Mobile header | `flux:header class="lg:hidden"` + `flux:sidebar.toggle icon="bars-2" inset="left"`; dropdown `position="top"` | `resources/views/components/layouts/app/sidebar.blade.php:71-80` |
| Header variant | `flux:header container` + `flux:navbar` (dashboard item), search tooltip with `h-10! [&>div>svg]:size-5` and `py-0!` overrides | `resources/views/components/layouts/app/header.blade.php:7-26` |
| Logo | `size-8 rounded-md bg-accent-content text-accent-foreground` tile + "Laravel Starter Kit" label `text-sm font-semibold` | `resources/views/components/app-logo.blade.php:1-5` |
| Settings page shell | Side `flux:navlist` column `md:w-[220px] me-10`; content `flux:heading` / `flux:subheading` + `mt-5 max-w-lg` slot | `resources/views/components/settings/layout.blade.php:1-21` |
| Auth screens | `x-layouts.auth.simple` → `layouts/auth/split|simple|card` — **TBD** (variants not read for values) | `resources/views/components/layouts/auth.blade.php:1-3` |

### 5.7 Calendar (FullCalendar)

The full command bar is app-owned markup; FullCalendar's built-in toolbar is
disabled (`headerToolbar: false`) so the card renders one Flux-styled bar
(`resources/js/calendar/options.js:292-304`).

| Part | Implementation | Source |
| --- | --- | --- |
| Toolbar | From 640px the command bar is one row: `[navigation][period][date picker][view toggle]`, with the date picker next to the period and the toggle at the right edge. At ≥1024px in month view the same order uses separate framed surfaces; week view keeps its existing centered title (centered over the bar at 1440px+). Below 640px the two-row bar anchors `[prev][period][next]` at the left with fixed gaps and pushes the Month badge to the right edge; the date picker stays text-sized and left-aligned beside Today | `resources/views/components/calendar/toolbar.blade.php:8-31`, `resources/views/components/calendar/date-picker.blade.php`, `resources/css/flatpickr-theme.css` |
| Filters and legend | Always-visible filter/legend row at ≥640px; in desktop month view it is a separate framed surface below the toolbar and above the calendar. From 640px the filters and the legend share one row; the `Priority:`/`Status:` prefixes hide at 640–1279px to fit. At 640–767px the legend groups may wrap inside that row so the selects keep their full labels; from 768px they stay on one line. Priority/Status selects are compacted from 640px and Clear Filters is icon-only with an accessible name; Filter button opens a bottom sheet below 640px (`fixed inset-x-2 bottom-2 z-30 max-h-[70vh] rounded-lg border-zinc-700 bg-zinc-800 p-3 shadow-xl`) | `resources/views/livewire/calendar-view.blade.php:12-45`, `resources/views/components/calendar/{legend,filters,priority-filter,status-filter,clear-filters}.blade.php`, `resources/css/calendar.css` |
| Month grid (tablet and desktop) | Weekday labels are uppercase short labels (SUN, MON, …) at every width in month view (week view keeps the locale short labels); at ≥640px, date numbers align to the upper-right, and the themed grid lines (`--fc-border-color: var(--cal-grid-border)`) and page fill (`--fc-page-bg-color: var(--cal-panel-bg)`) match at every width. Events remain in FullCalendar's natural day-cell flow below the date header (no fixed event offset); `dayMaxEvents: true` folds events that do not fit into `+N more`. Preserve the existing six equal week rows and grid sizing. Event times stay hidden at 640–900px per `docs/requirements.md` §4.7 | `resources/css/calendar.css`, `resources/js/calendar/options.js` |
| Views | Month (`dayGridMonth`) + Week (`timeGridWeek`); week: `allDaySlot: false`, `eventMinHeight: 22`, `eventShortHeight: 0`, `slotEventOverlap: false`, `nowIndicator: true`, `snapDuration: 00:05:00`, `selectable` + `selectMirror` (drag-to-create); month: `fixedWeekCount: true`, `dayMaxEvents: true` at ≥640px and a numeric cap below 640px, `eventMaxStack: 2`, `moreLinkClick: "popover"` from 640px (mobile swallows dot/more-link clicks so they stay visual only), custom `moreLinkContent: "+N<span class='fc-more-link-label'> more</span>"` | `resources/js/calendar/options.js`, `resources/js/calendar.js` |
| Month chip | `eventContent` renders `fc-custom-event` = priority band (3px left stripe) + time + title + ⋮ trigger (visible on hover/focus, hidden on touch) | `resources/js/calendar/options.js:459-479`, `resources/css/calendar.css:230-297` |
| Mobile dot (≤639px) | `eventContent` renders `fc-dot-event` = 8px priority dot + hidden text; up to 3 dot rows per cell (`MOBILE_DOT_MAX_EVENTS = 3`). Dots and `+N more` are visual only: taps open no popover, action menu, or modal, and the right-click menu is suppressed (the link is `pointer-events: none` so FullCalendar creates no popover DOM at mobile widths); a tap anywhere in the cell selects the day and drives the list below the grid, while long-press drag is still active. The fixed 44px day frame leaves a 2px gap between the date number and the dots, centers the folded link in the cell, and keeps geometry identical when the day is selected | `resources/js/calendar/options.js:439-457,23`, `resources/js/calendar.js`, `resources/css/calendar.css` |
| Week chip | Single-row compact chip (band \| time \| title \| ⋮), 22px; progressive time notation via container queries (meridiem hidden ≤99px, whole time ≤79px). On a viewport width change the `+N more` popover follows its source: the month popover re-anchors to its day cell, the week popover to the clicked more-link badge (never the all-day header cell that shares its `data-date`); both are clamped to the view harness and close at ≤639px | `resources/css/calendar.css:487-685`, `resources/js/calendar/options.js:306-341`, `resources/js/calendar.js` |
| "+N more" badge (week) | Repositioned from stretched link to a 22px compact pill at the collision slot's right edge (inline `top` kept, `bottom` dropped with `!important`); MutationObserver re-asserts placement + day-end clamp | `resources/js/calendar/event-utils.js:49-84,117-135,237-267`, `resources/css/calendar.css:646-685` |
| "+N more" popover | Dark skin `bg rgba(38,38,38,0.9)`, border `rgba(148,163,184,0.22)`; mobile: `max-width calc(100% - 1rem)`, body `max-height min(60vh, 360px)`, arrow hidden | `resources/css/calendar.css:113-132,722-726` |
| No-events overlay | `fc-no-events-overlay`: centered flex, `background rgba(9,9,11,0.6)`, icon circle 72px, offset by measured weekday-row height (`--fc-header-height`, set by `layout.js`) | `resources/css/calendar.css:731-773`, `resources/js/calendar/layout.js:1-34` |
| Loading overlay | `absolute inset-0 z-10 bg-zinc-900/60` + 32px spinner `animate-spin border-2 border-zinc-400 border-t-transparent` | `resources/views/components/calendar/loading-spinner.blade.php:1-4` |
| Tooltip | tippy.js, `theme: "dark"`, `placement: "right-start"`, HTML content (title, deadline, priority, status); hidden on touch pointers | `resources/js/calendar/options.js:102-205` |
| Event interactions | Drag to reschedule (`eventStartEditable`, `eventDurationEditable: false`, long-press 400ms on touch); right-click opens the context menu; click opens edit; week view drag-to-create opens the modal | `resources/js/calendar/options.js:30-31,344-365,481-491` |

---

## 6. States

| State | Treatment | Source |
| --- | --- | --- |
| Hover — toolbar buttons | `hover:bg-zinc-700/70 hover:text-zinc-100` (nav/Today), `hover:border-zinc-600 hover:text-zinc-100` (filter), `hover:text-zinc-200` (inactive toggle) | `resources/views/components/calendar/toolbar.blade.php:43,60,94,110,137` |
| Hover — chips/links | `opacity: 0.9` on `.fc-daygrid-event:hover`, `.fc-timegrid-event:hover`, more links | `resources/css/calendar.css:446-448,483-485,612-614,619-621` |
| Hover — ⋮ trigger | Reveal (`opacity: 1`) on event hover / focus-within; `hover`/`focus-visible` background `rgba(255,255,255,0.2)` | `resources/css/calendar.css:260-269` |
| Hover — daily list rows | `hover:bg-zinc-700/60` | `resources/views/components/calendar/daily-list.blade.php:31` |
| Hover — row actions | `opacity-70` → `hover:opacity-100` | `resources/views/components/tasks/task.blade.php:44` |
| Focus — Flux fields | `outline-hidden ring-2 ring-accent ring-offset-2 ring-offset-accent-foreground` | `resources/css/app.css:63-67` |
| Focus — calendar controls | `focus-visible:outline-2 focus-visible:outline-sky-500` | `resources/views/components/calendar/toolbar.blade.php:43,52,60,95,111,137`, `resources/views/components/calendar/daily-list.blade.php:31`, `resources/views/components/calendar/date-picker.blade.php:7` (focus-within form) |
| Focus — date picker | `focus-within:border-sky-500 focus-within:ring-1 focus-within:ring-sky-500` | `resources/views/components/calendar/date-picker.blade.php:7` |
| Selected — flatpickr day/month | `rgb(2, 132, 199)` (sky-600-ish) background/border, `text-zinc-100` | `resources/css/flatpickr-theme.css:59-63,89-94` |
| Selected — calendar day (mobile daily list) | `.fc-day-selected`: `rgba(56,189,248,0.16)` wash + inset ring `rgba(56,189,248,0.75)` (wins over the today wash by rule order) | `resources/css/calendar.css:206-213` |
| Today — calendar | `rgba(56,189,248,0.08)` wash on cell + weekday header; date number `#7dd3fc` weight 700; today tint intentionally transparent at the root (`--fc-today-bg-color`) | `resources/css/calendar.css:13,194-204,713-717` |
| Today — flatpickr | border `var(--color-zinc-500)` | `resources/css/flatpickr-theme.css:79-81` |
| Completed (calendar chip) | Text `#94a3b8` + `line-through` title; gray status ring `#64748b` | `resources/css/calendar.css:405-418,385-387,401-403` |
| Completed (mobile dot) | Dot dims: `opacity: 0.45` (priority color kept) | `resources/css/calendar.css:109-111` |
| Completed (daily list) | `text-zinc-500 line-through` | `resources/views/components/calendar/daily-list.blade.php:44-46` |
| Overdue | Chip ring `#b91c1c` (red-700); time label becomes a badge: background `#b91c1c`, white text, radius `0.2rem` | `resources/css/calendar.css:341-350,381-383,397-399` |
| Due soon | Chip ring + time badge `#d97706` (amber-600) | `resources/css/calendar.css:352-354,377-379,393-395` |
| In progress | Chip ring `#0369a1` (sky-700) | `resources/css/calendar.css:373-375,389-391` |
| Weekend | `rgba(148,163,184,0.05)` tint on Sat/Sun columns (month + week) | `resources/css/calendar.css:189-192,708-711` |
| Disabled/loading | Loading overlay `bg-zinc-900/60` + spinner; flatpickr disabled days `rgba(245,245,245,0.3)` | `resources/views/components/calendar/loading-spinner.blade.php:1-4`, `resources/css/flatpickr-theme.css:96-100` |

---

## 7. Priority colors, and conflicts with `docs/requirements.md`

### 7.1 Priority colors (single source: theme tokens)

Priority is expressed as a **left color band** on month/week chips, an **8px
dot** on mobile, and legend swatches. The palette is defined once as theme
tokens in `resources/css/app.css` (`--color-priority-*`, §4.3 compliant):
JS resolves the tokens as `var(--color-priority-*)` inline styles, Blade uses
the generated `bg-priority-*` utilities:

| Priority | Token | Hex | Tailwind name | Consumed by |
| --- | --- | --- | --- | --- |
| High | `--color-priority-high` | `#f97316` | orange-500 | `options.js` chip band, `daily-list.js` dot, `legend.blade.php` swatch |
| Medium | `--color-priority-medium` | `#3b82f6` | blue-500 | same three surfaces |
| Low | `--color-priority-low` | `#94a3b8` | slate-400 | same three surfaces + fallback (none/unknown) |

Red is reserved for overdue (§4.3) and never appears in the priority palette.

### 7.2 Known conflicts with `docs/requirements.md` (pending, not resolved)

The former priority-palette conflict (red/amber/blue vs the §4.3
orange/blue/gray) was resolved by adopting the token table above.

Other pending display-rule discrepancies noted during this audit (recorded
as-is, not fixed):

- **Overdue on mobile dots**: §4.3 requires a red ring on the dot; the mobile
  dot has no ring treatment — the red ring exists only on chips
  (`resources/css/calendar.css:381-383,397-399`), and dots only dim for
  completed (`resources/css/calendar.css:109-111`).
- **Time format**: resolved — the chip/tooltip/daily-list meridiem renders as
  uppercase "AM/PM" (`formatEventTimeParts`), and the Tasks screen deadline
  label uses the §4.4 "Nov 17, 2:00 PM" style (`TaskPresenter::deadlineLabel`).
- **Calendar availability**: the unsupported card says the calendar requires
  ≥1280px (`resources/views/components/calendar/unsupported.blade.php:9-11`),
  while §4.7 defines calendar behavior down to 320px (mobile dot view + day
  list). The dot/day-list implementation exists (`daily-list.blade.php`,
  `options.js`) — the gate and the requirement disagree.
- **Mobile day list row**: §4.7 says the day list "reuses the mobile card
  component from Tasks"; it is currently a dedicated row style
  (`resources/views/components/calendar/daily-list.blade.php:26-50`).
- **Sunday red**: not a conflict — weekends are tinted slate, not red
  (`resources/css/calendar.css:189-192`).

---

## 8. Open questions (could not be answered from the read scope)

1. **Presenter-driven classes** — `task.blade.php` pulls row classes, deadline
   classes, and badge colors from a presenter (`$presenter->rowClasses()`,
   `deadlineClasses()`, `badge()`); `app/Presenters/` is outside the read
   scope, so those color/spacing values are **TBD**.
2. **Flux component internals** — the exact styling Flux 2 applies to
   `flux:button`, `flux:input`, `flux:badge`, `flux:modal`, etc. lives in
   vendor `flux.css` (out of scope). Which Flux variants map onto
   `--color-accent` is **TBD**.
3. **Font loading** — where "Instrument Sans" files are loaded from
   (`resources/views/partials/head` and Vite config are outside the scope) is
   **TBD**.
4. **Light theme** — implemented in section 9 (tokens and theme-aware
   utilities); tracked by `docs/requirements.md` §7 / §8 Theme criteria.
5. **Theme switching** — the settings nav lists an "Appearance" item
   (`resources/views/components/settings/layout.blade.php:6`); the
   System/Light/Dark switch is implemented there (`$flux.appearance`).
6. **First day of week** — no `firstDay` option was found in the FullCalendar
   options read; whether Monday is enforced anywhere (§4.3) is **TBD**.
7. **Modal responsive behavior** — §4.2 requires the add/edit modal to be
   full-screen on mobile; the task modal markup is outside the read scope, and
   Flux's built-in responsive modal behavior is **TBD**.
8. **Auth screen design values** — the auth layouts
   (`layouts/auth/split|simple|card`) were not read for concrete values; their
   palette/spacing is **TBD**.

---

## 9. Light theme (implemented)

The app no longer hardcodes `class="dark"`: `<html>` follows the stored
appearance (System/Light/Dark) through Flux's `@fluxAppearance`, and every
screen ships light-first utility classes with `dark:` counterparts. Light
uses the same layout and the same layout-class names as dark; only the color
values change. The dark column records the implemented value (§2) and stays
unchanged.

### 9.1 App chrome

| Role | Light | Dark (current) |
| --- | --- | --- |
| Page background | `bg-white` | `dark:bg-zinc-800` |
| Sidebar / header surface | `bg-zinc-50 border-zinc-200` | `dark:bg-zinc-900 dark:border-zinc-700` |
| Panel / card surface | `bg-white border-zinc-200 text-zinc-900` | `bg-zinc-800/90 border-zinc-700 text-zinc-100` |
| Inset surface (toggle, picker, filter button) | `bg-zinc-100 border-zinc-300` | `bg-zinc-900/90 border-zinc-700/70` |
| Active toggle surface | `bg-zinc-200 text-zinc-900` | `bg-zinc-700 text-zinc-100` |
| Popover / menu surface | `bg-white border-zinc-200` | `bg-zinc-800 border-zinc-700` |
| Text (primary) | `text-zinc-900` | `text-zinc-100` |
| Text (secondary/muted) | `text-zinc-500` / `text-zinc-400` | `text-zinc-300` / `text-zinc-400` |
| Accent (logo tile, Flux focus ring) | `bg-neutral-800 text-white` (same as current light accent, §1) | unchanged |
| Hover — calendar controls | `hover:bg-zinc-200/70 hover:text-zinc-900` | `hover:bg-zinc-700/70 hover:text-zinc-100` |
| Overlay (loading, no-events) | `bg-white/60` / `bg-white/60` | `bg-zinc-900/60` |
| Empty state | `border-dashed border-zinc-300 text-zinc-400` | `border-zinc-700 text-zinc-400` |
| Danger | `text-red-600`, icon circle `bg-red-50 text-red-600` (classes already exist) | `text-red-400`, `bg-red-950/30` |

### 9.2 FullCalendar light skin (`#task-calendar`)

| Role | Light | Dark (current) |
| --- | --- | --- |
| Calendar panel background | `#ffffff` (white, opaque) | `rgba(38, 38, 38, 0.9)` |
| Event chip fill | `#ffffff` | `rgba(39, 39, 42, 0.92)` |
| Event chip border | `rgba(148, 163, 184, 0.35)` | `rgba(148, 163, 184, 0.22)` |
| Week-grid border | `rgba(148, 163, 184, 0.30)` | `rgba(148, 163, 184, 0.16)` |
| Grid text | `#1e293b` (slate-800) dates/chip titles; `#475569` (slate-600) weekday header, "+N more", popover; `#94a3b8` (slate-400) hour slot labels | `#e2e8f0` / `#cbd5e1` / `#94a3b8` |
| Today wash | `rgba(56, 189, 248, 0.08)` (same as dark) | same |
| Today date number | `#0284c7` (sky-600), weight 700 | `#7dd3fc` (sky-300) |
| Selected day (mobile) | `rgba(56, 189, 248, 0.12)` fill + inset ring `rgba(2, 132, 199, 0.75)` | `rgba(56, 189, 248, 0.16)` + `rgba(56, 189, 248, 0.75)` |
| Weekend tint | `rgba(148, 163, 184, 0.05)` (same as dark) | same |
| "+N more" popover | white background, border `rgba(148, 163, 184, 0.35)` | `rgba(38, 38, 38, 0.9)` |
| Completed chip text | `#94a3b8` + line-through (same as dark) | same |

Status rings and the time badges keep the dark values in both themes
(`#0369a1` / `#d97706` / `#b91c1c` / `#64748b`): they already pass contrast on
white, and red stays reserved for overdue (§7.1).

### 9.3 flatpickr light skin

| Role | Light | Dark (current) |
| --- | --- | --- |
| Panel | `#ffffff`, border `var(--color-zinc-200)` | `rgba(38, 38, 38, 0.9)`, border `var(--color-zinc-700)` |
| Month/nav text | `var(--color-zinc-800)`, hover `var(--color-zinc-600)` | `var(--color-zinc-100)` / `var(--color-zinc-300)` |
| Day text | `rgba(23, 23, 23, 0.9)`; weekday header `rgba(23, 23, 23, 0.6)`; disabled/out-of-month `rgba(23, 23, 23, 0.3)` | `rgba(245, 245, 245, …)` variants |
| Hover | `var(--color-zinc-100)` background/border | `var(--color-zinc-700)` |
| Selected | `rgb(2, 132, 199)` background, `#ffffff` text (same hue as dark) | `rgb(2, 132, 199)` + `var(--color-zinc-100)` |
| Today | border `var(--color-zinc-400)` | border `var(--color-zinc-500)` |

### 9.4 Notes

- Priority colors (`--color-priority-*`, §7.1) are shared by both themes;
  `#f97316` / `#3b82f6` / `#94a3b8` remain distinguishable on white.
- The overdue red stays `#b91c1c` (ring/badge) and `text-red-600` (text roles)
  in light; distinguishable from the priority palette in both themes.
- Implementation: `calendar.css` and `flatpickr-theme.css` resolve these
  values from CSS custom properties (`--cal-*` on `#task-calendar`, `--fp-*`
  on `.flatpickr-calendar`) that the `.dark` block flips, the layouts no
  longer hardcode `class="dark"`, and the System/Light/Dark switch lives on
  the existing Appearance page. Tracked by `docs/requirements.md` §7 (Theme)
  and §8 (Theme criteria).
