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
| Real font metrics | The measured "+N more" label widths (worst case "+99 more" ≈ 63.5px, hide threshold 65px row width, display boundary ≈ 528px viewport) were taken with headless Chromium fonts. Device fonts (San Francisco) may differ, and the ~2px slack is thin. |
| Real touch | `hasTouch` synthesizes the event sequence but not finger hit areas, sticky hover states, or double-tap zoom. |
| Orientation change | Emulation substitutes `setViewportSize`; real rotation triggers relayout plus address-bar movement. Rotation is also the only way to cross the container-query boundaries on a fixed-width phone (portrait 390px → hidden side, landscape 844px → visible side for both the ≈528px label boundary and the 639px view-switch boundary). |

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

## A. Month view "+N more" label (container-query boundary)

The label visibility is driven by a container query on the link's row
wrapper (`.fc-daygrid-day-bottom`): hidden while the row is under 65px
(the widest realistic label, "+99 more", measures ≈63.5px), visible above.
On a month grid the row is (viewport − chrome) / 7 − 5, so the boundary
sits near a 528px viewport.

- [ ] **A1. Portrait (390px)** — the more-link shows "+N" only (no
      " more" suffix) and does not bleed into the adjacent cell.
- [ ] **A2. Rotate to landscape (844px)** — the label switches to the
      full "+N more" form (rotation crosses the ≈528px boundary).
- [ ] **A3. Rotate back to portrait** — the label returns to "+N" only
      (the container query re-evaluates in both directions).
- [ ] **A4. Tap the "+N" link** — the popover opens and every folded
      event is reachable.
- [ ] **A5. iPad (768px)** — the full label renders and stays inside its
      cell (this is the real-font check of the 65px threshold).

## B. Week view chips and badges (P1–P4) — iPad or phone landscape (>639px)

- [ ] **B1. Chip height ≈22px** — the content (time / title / ⋮) stays
      inside the chip box, with the priority band on the left edge.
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
- [ ] **B7. ⋮ tap target** — the ⋮ trigger stays a 24px tap area on touch
      (the compact 1rem size is desktop-only) and the chip still opens
      the modal when tapped outside the trigger.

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

## D. Popover (bottom sheet)

- [ ] **D1. Scrolling** — on a dense day the popover body scrolls and the
      last event is reachable.
- [ ] **D2. Closing** — both the ✕ button and an outside tap close it.
- [ ] **D3. Tap inside the popover** — tapping an event opens the edit
      modal, not a context menu (regression check for the mobile tap
      fix).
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

## F. Command bar and filter popover

The command bar is a fixed grid per breakpoint (not flex-wrap):
row 1 = period title, row 2 = navigation + view toggle, row 3 = date
picker + filter; it collapses to two rows from 768px and one row from
1440px (calendar-wide).

- [ ] **F1. Tablet command bar (768px–1439px)** — the period title
      ("October 2026" in month view, the week's range in week view) is on
      the upper row, fully visible and centered. The lower row keeps
      previous/next, Today, and date picker on the left, with Month/Week
      and Filter on the right. Controls do not overlap; the date-picker
      value is fully visible in its compact control, with no extra Flux
      input frame.
- [ ] **F2. Wide command bar (1440px and wider)** — the one-row layout is
      retained, with the period title centered on the whole bar width and
      all controls naturally aligned without overlap.
- [x] **F3. Mobile command bar (below 768px)** — the three-row layout is
      stable at 320px and 390px: title on top, prev/next/Today with the
      view toggle in the second row (Today's label never truncates), date
      picker with the icon-only Filter button in the third row. The title
      shows the displayed period in full, wrapping if needed rather than
      truncating, and Filter's funnel icon is still large enough to tap.
- [x] **F4. Filter bottom sheet (below 768px)** — the Filter button opens
      the legend/filters as a bottom sheet pinned to the viewport bottom
      (full width with side margins); it stays inside the viewport at
      320px, scrolls horizontally to show everything (picker selects and
      scroll picking both usable, edge-swipe for back navigation must
      close the sheet or not trap the gesture), and an outside tap closes
      it. The sheet does not hide behind or above the keyboard when a
      select is focused.
- [ ] **F5. Filter popover from 768px up** — the Filter button opens the
      anchored popover with the color legend on top and the filters below;
      it stays inside the viewport and an outside tap closes it.
- [x] **F6. Filters in the popover** — changing the priority/status
      select re-renders the calendar, and the Clear Filters button
      appears only while a filter is active.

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
      and from the priority band's bright red/amber/blue on the same
      chip when viewed next to one another.
- [ ] **G2. Month view ring** — the ring only recolors the existing 1px
      border (no layout shift vs. the neutral slate border); chips in
      the "+N more" popover carry the ring too.
- [ ] **G3. Legend swatch match** — in the filter sheet, the outlined
      status swatches read as the same deep tones as the chips' rings.
- [ ] **G4. Completed chips** — a completed task shows the gray ring
      over its neutral fill, with muted text and a strikethrough title.
- [ ] **G5. Time-label badge contrast** — the overdue/due-soon badges
      use the deep red/orange backgrounds with white text (mirroring the
      rings); the white text stays readable at 12px on both colors.
