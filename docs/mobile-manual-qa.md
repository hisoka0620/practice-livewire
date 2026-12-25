# Mobile Real-Device Manual QA Checklist

Manual verification checklist for the calendar view on physical mobile
devices. All automated coverage (Pest, Playwright E2E) runs against a
fixed-viewport emulation; the items below cover what emulation cannot
reproduce. Run this checklist once per significant calendar UI change.

## Why a real device is required

Playwright emulation cannot reproduce:

| Gap | Why it matters |
| --- | --- |
| iOS Safari dynamic viewport | The address bar expands/collapses during use, changing the viewport height while the calendar is mounted. Affects `getCalendarHeight()` and the bottom-sheet popover placement. |
| Real font metrics | The measured "+N more" label widths (worst case "+99 more" at the compact 0.6rem font, hide threshold 50px row width, display boundary ≈420px viewport) were taken with headless Chromium fonts. Device fonts (San Francisco) may differ, so check both sides of the boundary on-device. |
| Real touch | `hasTouch` synthesizes the event sequence but not finger hit areas, sticky hover states, or double-tap zoom. |
| Orientation change | Emulation substitutes `setViewportSize`; real rotation triggers relayout plus address-bar movement. Rotation is also the only way to cross the container-query boundaries on a fixed-width phone (portrait 390px → compact "+N", landscape 844px → full "+N more" and the 639px view-switch boundary). |

## Setup

1. Serve the app on the LAN: `php artisan serve --host=0.0.0.0 --port=8017`,
   then open `http://<mac-lan-ip>:8017` on the phone (same Wi-Fi).
2. Prepare test data by hand:
   - Section A: 5–6 tasks on one date (e.g. Oct 6, 10:00) to surface a
     "+N more" link in month view.
   - Section B: two tasks 5 minutes apart, plus enough tasks to fold one
     into a "+1 more" badge (eventMaxStack 2).
3. Budget: 15–30 minutes for all sections.

**Out of scope:** Web Push on a real device. Push requires a secure
context, which plain HTTP on a LAN does not provide — testing it needs a
tunnel (ngrok/expose) and is tracked separately.

## Recording results

For every item record: OK / NG, a screenshot, device model, OS and Safari
version, orientation, and `window.innerWidth` at the time. The width and
orientation are required for any NG — boundary bugs are diagnosed from
them.

## A. Month view "+N more" label (row-width boundary)

Mobile (≤ 639px) month cells render priority dots in one horizontal row
(max 3 dots, `MOBILE_DOT_MAX_EVENTS`), so a "+N more" link exists whenever
a day holds 4+ events. Above 639px the fit-based fold (`true`) applies and
chips render as before. The compact "+N" is the default on mobile: a
container query on the link's row wrapper (`.fc-daygrid-day-bottom`) reveals
the " more" suffix only when the row is at least 50px wide. On a month grid
the row is (viewport − chrome) / 7 − 5, so the boundary sits near a
420px viewport (~47px row at 390px, ~52px at 424px). The compact cell also
keeps the harness row short so the link is painted inside the cell, not
clipped by its overflow. Its size is now the `--calendar-mobile-cell-height`
token (44px) and the dots use `--calendar-mobile-dot-size` (6px); all mobile
rules live in the single `@media (max-width: 639px)` block in `calendar.css`.

- [ ] **A1. Portrait (390px)** — the day shows 3 dots side by side + the
      compact "+N" link (no " more" suffix) and neither bleeds into the
      adjacent cell.
- [ ] **A2. Wider phone / landscape (≥424px)** — the same day now shows
      "+N more" on one line inside the cell, not cut off at the cell's bottom
      edge (the 0.6rem font keeps a 2-digit count from clipping).
- [ ] **A3. Rotate back to portrait** — the label returns to "+N" only
      (the container query re-evaluates in both directions).
- [ ] **A4. Tap the "+N" link** — nothing opens and no popover DOM is
      created: no popover, no action menu and no modal. The date cell becomes
      selected (sky tile) and every folded task appears in the list below
      the grid. The same happens when tapping a dot or empty space in any
      cell. Resizing or rotating to a wider width must not reveal a popover
      from the mobile tap; a fresh tap at the wider width still opens it.
      Conversely, a popover opened at a wider width must be closed when the
      screen drops to 639px or below, with no horizontal overflow; between
      640px and wider widths it stays open and follows its source cell. A
      closed popover is not restored when the screen widens again. Rapid
      resizes (DevTools device toolbar / rotation) settle with the month grid
      drawn, no popover DOM, and no horizontal scroll.
- [ ] **A5. iPad (768px)** — the full label renders and stays inside its
      cell (this is the real-font check of the 50px threshold).

## B. Week view chips and badges (P1–P4) — iPad or phone landscape (>639px)

- [ ] **B1. Chip height ≈22px** — the content (time / title) stays
      inside the chip box, with the priority band on the left edge. The
      ⋮ trigger is desktop-only: touch hides it and the freed lane space
      belongs to the title.
- [ ] **B2. Narrow lanes** — two deadlines 5 minutes apart render side by
      side; with the time notation dropped, the band and title remain
      visible and inside the chip.
- [ ] **B3. Badge placement** — the "+1 more" badge (eventMaxStack 2)
      sits at the chip row's right edge, centered in the 22px row with no
      extra padding, painted over the right-hand chip (chips keep their
      natural half/half lanes — no narrowing), and never covers a chip's
      priority band.
- [ ] **B4. Re-render reapply (P3 observer)** — after a filter change or
      task creation re-renders the calendar, the badge placement and
      late-night chip clamp are re-applied and do not drift.
- [ ] **B5. Badge vs. band** — the badge overlays the right-hand chip at
      the column's right edge and never covers either chip's priority
      band; covered chips stay clickable and expose their titles via the
      hover tooltip.
- [ ] **B6. Late-night chips** — create a few deadlines at 23:45–23:59:
      every chip stays fully visible, its bottom edge clamped to the
      day's bottom boundary instead of being clipped at 24:00.
- [ ] **B7. Tap → action menu** — the ⋮ trigger is hidden on touch
      everywhere (cells, week lanes, popover); tapping a chip opens the
      action menu (Edit / Mark as Complete / Delete) at the tap point,
      clamped inside the viewport even for edge-of-grid chips, and the
      menu's Edit item opens the task modal.
- [ ] **B8. Short-height week view (≤640px tall)** — the week grid keeps
      the container height instead of growing with its content, so the
      time body scrolls inside the grid while the day header and the
      command surface stay in place; the page itself does not grow from
      the week view.
- [ ] **B9. Popover rotation** — with a week "+N more" popover open,
      rotating / resizing between widths ≥640px keeps it aligned to the
      clicked badge and inside the calendar harness (never jumping to the
      day header or overflowing the card), with no horizontal scroll.
      Dropping to ≤639px closes it.

## C. View switching (639px boundary = `MOBILE_CALENDAR_MAX_WIDTH`)

- [ ] **C1. Portrait (390px)** — month view is forced; the week button is
      hidden.
- [ ] **C2. Rotate to landscape (844px)** — the week button appears and
      month/week switching works.
- [ ] **C3. Rotate back to portrait while in week view** — the calendar
      returns to month view without a broken layout (six-week fit, no
      clipped rows).
- [ ] **C4. Reload** — after a reload in portrait, localStorage restores
      month view (the week selection is not restored into an impossible
      state).
- [ ] **C5. Reload restores the displayed period** — navigate to a past or
      future month (or week), then reload: the calendar reopens that exact
      period instead of jumping back to today. Clearing
      "calendarStartDate:<user id>" from localStorage (first visit) anchors on
      today again — the key is scoped per account, so switching users does
      not restore the other user's period.

## D. Popover (bottom sheet)

- [ ] **D1. Scrolling** — on a dense day the popover body scrolls and the
      last event is reachable.
- [ ] **D2. Closing** — both the ✕ button and an outside tap close it.
- [ ] **D3. Tap inside the popover** — tapping an event opens the action
      menu at the tap point (no ⋮ on touch); the menu's Edit item opens
      the task modal, and Mark as Complete / Delete act on the tapped
      task.
- [ ] **D4. Rotate with the popover open** — position, size, and
      maxHeight follow the new viewport.

## E. iOS Safari specifics

- [ ] **E1. Address bar** — collapsing/expanding the address bar keeps
      the calendar height correct: the last week is never cut off and no
      dead space is left at the bottom.
- [ ] **E2. Safe areas** — the notch/home indicator never hides the
      header or the last week row.
- [ ] **E3. Scroll bounce taps** — tapping while the rubber-band scroll
      is settling does not trigger unintended actions (e.g. accidental
      modal opens).
- [ ] **E4. Double-tap zoom** — rapid taps on chips or the more-link
      never trigger page zoom.

## F. Command bar and filters

The command bar is a fixed grid per breakpoint (not flex-wrap): row 1 =
period title, row 2 = navigation + view toggle, row 3 = date picker at
640–767px; below 640px it is a two-row bar (row 1 = prev / title / next /
static "Month" badge, row 2 = Today + date picker + Filter). At 768–1023px
it uses two rows, and from 1024px it fits one row. The filter bar and its
legend are always visible from 640px up; only narrower screens use the
Filter popover.

- [ ] **F1. Tablet command bar (768px–1023px)** — one row in the order
      previous/next + Today, the period title ("October 2026" in month view,
      the week's range in week view), the date picker, then Month/Week at
      the right edge. The title and date-picker value are fully visible;
      controls do not overlap and the picker has no extra Flux input frame.
- [ ] **F2. Desktop month layout (1024px and wider)** — navigation and the
      displayed month sit on the left of the command bar; the date picker and
      Month/Week switch sit on the right. The existing filters and legend are
      in their own framed row below it. Weekday labels are uppercase and day
      numbers are left-aligned in the month grid. Controls do not overlap at
      1024px or 1440px; six equal week rows still fit the viewport. Switch to
      Week and confirm its existing centered-title layout remains unchanged.
- [x] **F3. Mobile command bar (below 640px)** — the two-row layout is
      stable at 320px and 390px: row 1 anchors previous / the period title /
      next at the left with equal gaps, while the static "Month" badge sits
      at the right edge; the trio keeps its position as the width changes.
      Row 2 holds Today (sky-colored), a text-sized date picker left-aligned
      beside it, and the Filter button with its label and an orange dot
      while a filter is active. The title shows the displayed period in
      full (smaller type only at ≤360px, never wrapped), the picker frame
      does not stretch past its label, and Filter's funnel icon is still
      large enough to tap.
- [ ] **F3b. Tablet narrow command bar (640–767px)** — the same one-row
      order as at 768px fits at both width edges (640px / 767px): compact
      navigation, title, date picker, and Month/Week. Controls do not
      overlap, and the filters below stay on one row with the full
      "All Priorities" / "All Statuses" labels visible.
- [x] **F4. Filter bottom sheet (below 640px)** — the Filter button opens
      the legend/filters as a bottom sheet pinned to the viewport bottom
      (full width with side margins); it stays inside the viewport at
      320px, scrolls horizontally to show everything (picker selects and
      scroll picking both usable, edge-swipe for back navigation must
      close the sheet or not trap the gesture), and an outside tap closes
      it. The sheet does not hide behind or above the keyboard when a
      select is focused.
- [ ] **F5. Always-visible filter bar (640px and wider)** — priority and
      status controls plus the priority/status legend share one row
      without opening a popover. Their `Priority:` / `Status:` prefixes
      hide at 640–1279px to fit; at 640–767px the legend groups may wrap
      inside that row (as in the tablet design) while the selects keep
      their full labels, and from 768px they stay on one line. The compact
      selects and the icon-only Clear Filters button keep their border and
      focus ring. Confirm the month grid resizes when the bar height
      changes and all controls remain usable.
- [x] **F6. Filters** — changing the priority/status select re-renders
      the calendar, and the Clear Filters button appears only while a
      filter is active.

## G. Deadline status ring (tinted border, neutral chip fill)

The chip fill stays neutral and the ring is a flat 1px line: the status
is read from deep, theme-harmonized hues keyed on the chip's
`fc-status--*` tag — overdue = deep red `#B91C1C`, due soon = deep
orange `#D97706`, in progress = deep blue `#0369A1`, completed = gray
`#64748B`. The tones stay clearly apart from the bright priority-band
colors on the same chip. Month chips carry it on their border, the 16px
week chip in an inset box-shadow. Real-device checks: ring visibility on
OLED/dim screens, no chip geometry change, and the legend swatches
matching the ring tones.

- [ ] **G1. Week view ring** — the deep-toned ring shows inside the 22px
      chip without changing its height or squeezing the time/title; the
      four hues (red / orange / blue / gray) stay apart from each other
      and from the priority band's bright orange/blue/gray on the same
      chip when viewed next to one another.
- [ ] **G2. Month view ring (≥640px)** — the ring only recolors the
      existing 1px border (no layout shift vs. the neutral slate border);
      chips in the "+N more" popover carry the ring too. Below 640px month
      cells render dots without a chip border, so the ring applies only to
      the popover rows there (their dot keeps the priority color and the
      completed rows dim instead of graying).
- [ ] **G3. Legend swatch match** — in the always-visible filter bar
      (≥640px) or mobile filter sheet, the outlined status swatches read
      as the same deep tones as the chips' rings.
- [ ] **G4. Completed chips** — a completed task shows the gray ring
      over its neutral fill, with muted text and a strikethrough title.
- [ ] **G5. Time-label badge contrast** — the overdue/due-soon badges
      use the deep red/orange backgrounds with white text (mirroring the
      rings); the white text stays readable at 12px on both colors.

## H. Month view six-week grid (`fixedWeekCount: true`, uniform rows)

The month grid always renders six week rows. From 640px up the flex
container fills the space left below the page header and the command
surface (toolbar + filter bar), and FullCalendar's `height: "100%"` plus
`expandRows` divides that space into six equal rows at every viewport
height — there is no content-driven height fallback any more. Density is
a CSS concern (max-height media queries in `calendar.css`):

- 800px and taller: normal density, 88px day-frame minimum.
- 650–799px: 70px minimum, smaller date number and event row.
- 500–649px: 48px minimum, densest type; the date number, one event row,
  and "+N more" remain visible.
- Below 500px: the 48px floor holds and the whole page scrolls.

Fit guarantee: every width from 640px with a height of 500px or more.
The month grid itself is identical from tablet to desktop: uppercase
weekdays, upper-right date numbers, natural event flow below the date
header, and themed internal grid lines; only the toolbar/filter framing
differs (shared surface at 640–1023px, separate surfaces at 1024px+).
The month view never scrolls (no second scroll area); below the
guarantee the page scrolls instead. From 640px up the outer card is
gone: the grid is its own bordered surface. The narrow-mobile layout
(≤639px) uses a compact 44px day-frame floor, no cell separators, and a
card frame with an in-card priority legend.

- [ ] **H1. Uniform week-row heights** — including weeks holding event
      dots/chips and a "+N more" row next to completely empty weeks: no
      row is visibly taller or shorter, at any of the density tiers.
- [ ] **H2. Stable across months** — navigating to a month that would
      naturally render 4 or 5 rows keeps the same row height; the grid
      never scrolls inside its body.
- [ ] **H3. Trailing gray days** — the next month's grayed-out days are
      always visible in the bottom row (Google Calendar style), and taps
      on them behave like any other day cell.
- [ ] **H4. Rotation stability (mobile)** — rotating portrait ↔ landscape
      re-sizes the auto container without clipping the last row; page
      scrolling on short viewports is expected (never an inner scroll).
- [ ] **H5. Dense-cell fill** — on portrait phones, a day with more
      events than fit renders 3 dots in one row + the "+N more" link,
      all inside the 44px cell without touching the next week's row. Real
      font metrics can add a few px over the headless calibration values.
- [ ] **H6. Short-height tiers (desktop/tablet, ≥640px)** — at 500–649px
      tall the densest tier shows the date number, one event row, and
      "+N more" without clipping; at 650–799px the mid tier stays legible;
      at 800px+ the 88px floor applies. The page does not scroll at any
      guaranteed height (500px and taller from 640px up).
- [ ] **H7. Below the floor** — below the guarantee (for example a 450px
      browser height) the page scrolls while the month grid keeps its
      48px floor and never grows an inner scrollbar.
- [ ] **H8. Framing** — from 640px up no outer card surrounds the
      calendar. At 640–1023px, the toolbar and filter bar share one border;
      at 1024px+ in month view, the toolbar and filter bar have separate
      borders. The grid has its own border at both tiers, and the legend
      stays visible on the same row as the filters from 640px.
- [ ] **H9. Desktop month layout** — at 1024px and 1440px, the toolbar,
      filter/legend bar, and calendar appear as three ordered rows. Day
      numbers are at the upper-right of each cell; events start below the
      date header and dense days fold into FullCalendar's `+N more` link
      without overlap. `calendar-month-fit.spec.ts` checks these viewports
      with geometry assertions; screenshot baselines exist only at mobile
      widths (320–640px).

- [ ] **H10. Tablet month grid matches desktop (640–1023px)** — at 640px,
      768px, and 1023px the grid uses the same uppercase weekday header,
      upper-right date numbers, natural event flow, and themed internal
      grid lines as at 1024px/1440px (only the toolbar/filter framing
      differs), with event times hidden per the tablet rule. Check both
      light and dark themes: the grid lines and today wash must be the
      same tones as on desktop, and dense cells must still fold into
      `+N more` inside the 48px floor at 500px tall.

## I. Week-view drag-to-select creation (≥639px: iPad, landscape phone)

The week grid is `selectable` with a `selectMirror` preview (5-minute snap
grid). Creation in the week view flows through the `select` handler alone —
`dateClick` no longer opens the modal there, because every empty-slot click
also fires a one-snap selection and would open it twice. The month grid is
unchanged (click-based `dateClick` creation).

- [ ] **I1. Drag 10:00 → 10:30 on an empty slot** — a translucent mirror
      follows the drag, and the task modal opens with the deadline prefilled
      at 10:30 (the exclusive selection end).
- [ ] **I2. Simple click on 10:00** — the modal prefills 10:00 (parity with
      the pre-`selectable` dateClick behavior), not 10:05.
- [ ] **I3. Selection highlight** — after the modal opens (or is cancelled),
      the highlighted block is cleared; it does not stay painted behind the
      modal.
- [ ] **I4. Dragging precision** — snapping keeps a manually-typed minute
      deadline sane when dragged: rescheduling a 23:47 chip moves it in
      5-minute steps, not 30-minute hops.
- [ ] **I5. Month-view regression** — clicking a month day cell still opens
      the create modal with the usual prefill; dragging chips in the month
      grid still reschedules dates and never starts a selection.
- [ ] **I6. Touch (iPad / landscape phone)** — a finger drag on an empty
      week-grid slot starts a selection only after an intentional hold-and-
      move, and page scrolling still wins for plain scroll gestures.

## J. Touch long-press dragging in the month view (phones)

Month events (priority dots below 639px, chips above) remain draggable on
touch, but activation now requires a deliberate long-press hold
(`longPressDelay: 400` instead of FullCalendar's short default). Scroll
gestures that begin on an event must not turn into event drags. The
swipe/long-press splitting and the reschedule itself are covered by the
"touch long-press chip drag" E2E at a desktop-size touch viewport
(`tests/e2e/calendar-interactions.spec.ts`); phones stay manual because
the mobile fold instantly overflows the month grid.

- [ ] **J1. Flick scroll starting on a dot/chip** — the page scrolls
      smoothly; the event is never lifted off its cell mid-scroll and no
      deadline changes.
- [ ] **J2. Long-press then move** — holding a dot/chip (~0.4s) then
      dragging moves it onto another day; dropping saves the rescheduled
      date and a plain scroll attempt after the hold lifts the event back.
- [ ] **J3. Reschedule still saves on mobile** — a successful long-press
      drag writes the new date (chips may show server refresh latency;
      no error modal should appear).

## K. Mobile month dots and the selected-day task list (≤ 639px)

The mobile month view replaces chips with one priority dot per event
(up to 3 dots in a horizontal row + a "+N more" link), with a compact
flat grid and a priority legend inside the card. It also adds a task list
panel under the grid: the initially selected day (today) is highlighted
as a rounded tile and its tasks are listed below. Real-device checks
cover what emulation cannot: dot tap targets with real fingers, highlight
legibility on the real screen, and the panel's behavior under the dynamic
viewport.

- [ ] **K1. Dots are visual only, the cell selects** — each dot is large
      enough to see and tap, but tapping a dot (or `+N more`) opens nothing:
      no action menu, popover, or modal. It does select the day (sky tile)
      and the day list below the grid is the only place to inspect and edit
      tasks. Right-click also shows no context menu on mobile. Long-press
      drag still works; check J2/J3.
- [ ] **K2. Day-number taps move the selection** — tapping a date number
      highlights that cell with the rounded sky ring/fill and swaps the
      list below to that day's tasks; the previously selected cell loses
      its highlight.
- [ ] **K3. Initial selection = today** — opening the calendar selects
      today with the rounded tile, lists today's tasks under the grid,
      and the heading shows the full weekday ("Thursday, Oct 15").
- [ ] **K4. List ordering** — rows sort by time; same-instant tasks show
      the higher priority first. Each row shows its priority dot, the
      time, and the title (wrapping, not truncated).
- [ ] **K5. Month navigation clears the selection** — prev/next month
      removes the highlight and shows the hint ("Tap a date to see that
      day's tasks."); Today returns to the current month and re-selects
      today.
- [ ] **K6. Empty day** — a selected day without tasks shows "No tasks
      for this day." with an "Add task" shortcut that opens the create
      modal prefilled (past day → 0:00, future day → now).
- [ ] **K7. List tap opens the task** — tapping a list row opens the
      task modal; a completed task's title is struck through in the list
      as on the calendar.
- [ ] **K8. Panel under the dynamic viewport** — collapsing/expanding
      the iOS address bar keeps the grid and the list panel usable
      without overlap; the panel never pushes the "+N more" popover off
      screen.
- [ ] **K9. Two-row toolbar during rotation** — rotating portrait ↔
      landscape across the 639px boundary swaps the two-row bar and the
      640–767px three-row bar without overlap or clipped labels.

## L. Light theme on a real screen

The app now follows System / Light / Dark (Appearance settings). Emulation
cannot judge real brightness, anti-aliased borders on white, or the system
switch crossing the OS setting, so check the light theme on-device.

- [ ] **L1. Appearance switch** — Settings → Appearance: Light and Dark
      apply immediately, and the choice survives closing the browser and
      reopening the app (System follows the OS toggle).
- [ ] **L2. Calendar legibility in light** — on a bright screen the white
      chips keep their 1px border, the priority band and the status ring of
      an overdue chip are clearly distinct, and the "+N more" link and hour
      labels stay readable.
- [ ] **L3. Selected day and today** — the sky wash on today and the
      stronger selected-day fill/ring are distinguishable from each other
      and from the weekend tint on a real display.
- [ ] **L4. Date picker and popovers** — the flatpickr month grid, the
      filter popover, and the mobile action menu all render on a light
      surface with no dark-theme leftovers (dark panel or unreadable text).
- [ ] **L5. Tasks, Dashboard, and toasts in light** — row borders, the
      priority badge, deadline colors, the Undo toast, and the overdue
      banner remain readable when the OS is in light mode.

## M. Compact month grid (target design, ≤ 639px)

The mobile month card intentionally departs from FullCalendar's default
grid: no cell borders or weekend/today wash, ~44px rows, centered date
numbers, dots in one horizontal row, a rounded selected-day tile, and a
priority legend at the bottom-right of the card.

- [ ] **M1. Flat grid** — no vertical/horizontal cell lines, no weekend
      tint, no today wash; only the card surface and the in-card legend
      divider are visible.
- [ ] **M2. Compact rows** — all six week rows are the same height on a
      real phone, with the date number centered above the dots; adjacent
      months are clearly faded but their dates are still readable.
- [ ] **M3. Dot colors and legend** — High / Medium / Low dots match the
      High / Medium / Low entries in the card's legend on the real screen,
      including the overdue ring on an overdue dot.
- [ ] **M4. Selected tile** — the selected day shows a rounded tile with
      a 1px sky ring and a readable sky date number, not a full-cell fill;
      it remains visible at night brightness and in light mode.
- [ ] **M5. Real-font overflow** — long month names and a "+99 more" link
      do not overlap adjacent columns at 320px and 390px; the period title
      stays on one line.
- [ ] **M6. Uppercase weekdays at every width** — the month header shows
      three-letter names in caps ("SUN MON TUE WED THU FRI SAT") at 320px,
      390px, 480px, and every wider width without clipping or touching
      adjacent columns. Week view keeps the locale's title-case short
      labels ("Sun"…).
- [ ] **M7. More link and dot spacing** — a folded `+N` / `+N more` link is
      centered in its day cell at 320px, 390px, 480px and 639px, the first
      dot row sits a few pixels below the date number, and tapping a day to
      select it does not move the dots or the link (no selection gap jump).

