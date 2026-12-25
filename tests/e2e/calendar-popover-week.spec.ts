import { expect, test } from "@playwright/test";
import {
    dispatchOrientationChange,
    expectCalendarSettled,
    resizeBurst,
    setDeviceViewport,
} from "./support/calendar";
import {
    expectPopoverAtBadgeTop,
    expectPopoverAnchoredToBadge,
    expectPopoverSettlesOnBadge,
    readWeekPopoverGeometry,
} from "./support/geometry";
import { seedAndOpenCalendar } from "./support/seed";


test("keeps a week-view popover aligned to its more link while the width changes", async ({
    page,
}) => {
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    await seedAndOpenCalendar(
        page,
        Array.from({ length: 6 }, (_, index) => ({
            title: `Week anchor event ${index + 1}`,
            deadline: "2026-10-01T11:30:00-07:00",
        })),
    );

    await page.setViewportSize({ width: 768, height: 900 });
    await page.locator('[data-calendar-view="timeGridWeek"]').click();
    const badge = page.locator("#task-calendar .fc-timegrid-more-link").first();
    await expect(badge).toBeVisible();
    await badge.click();
    const popover = page.locator("#task-calendar .fc-popover");
    await expect(popover).toBeVisible();
    const narrow = await readWeekPopoverGeometry(page);
    expectPopoverAtBadgeTop(narrow);

    // Widening moves the day column (and its badge) right. The popover must
    // move with it instead of keeping the old harness-relative offset.
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect
        .poll(async () => (await readWeekPopoverGeometry(page)).pop.left)
        .toBeGreaterThan(narrow.pop.left + 100);
    await expectPopoverAnchoredToBadge(page);
    await expectPopoverSettlesOnBadge(page);

    // Shrinking again keeps the badge's row and stays inside the harness.
    await page.setViewportSize({ width: 1024, height: 900 });
    await expect
        .poll(async () => (await readWeekPopoverGeometry(page)).clientWidth)
        .toBe(1024);
    await expectPopoverSettlesOnBadge(page);
});

test("keeps a week popover inside the harness under device-toolbar resizes", async ({
    page,
}) => {
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    await seedAndOpenCalendar(
        page,
        Array.from({ length: 6 }, (_, index) => ({
            title: `Week toolbar event ${index + 1}`,
            deadline: "2026-10-03T11:30:00-07:00",
        })),
    );

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator('[data-calendar-view="timeGridWeek"]').click();
    const badge = page.locator("#task-calendar .fc-timegrid-more-link").first();
    await expect(badge).toBeVisible();
    await badge.click();
    const popover = page.locator("#task-calendar .fc-popover");
    await expect(popover).toBeVisible();
    expectPopoverAtBadgeTop(await readWeekPopoverGeometry(page));

    // Chrome's device toolbar emulates mobile device metrics: innerWidth can
    // stay stale while the CSS layout viewport already shrank to 1024/768.
    for (const width of [1024, 768]) {
        await setDeviceViewport(page, width);
        await expect(popover).toBeVisible();
        await expect
            .poll(async () => (await readWeekPopoverGeometry(page)).clientWidth)
            .toBe(width);
        await expectPopoverSettlesOnBadge(page);
    }

    const beforeWide = await readWeekPopoverGeometry(page);
    await setDeviceViewport(page, 1440);
    await expect(popover).toBeVisible();
    await expect
        .poll(async () => (await readWeekPopoverGeometry(page)).clientWidth)
        .toBe(1440);
    await expectPopoverSettlesOnBadge(page);
    const afterWide = await readWeekPopoverGeometry(page);
    expect(
        Math.abs(
            afterWide.pop.left - beforeWide.pop.left -
                (afterWide.link.left - beforeWide.link.left),
        ),
    ).toBeLessThanOrEqual(20);
});

test("settles after a week-view popover is resized to mobile", async ({
    page,
}) => {
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    await seedAndOpenCalendar(
        page,
        Array.from({ length: 6 }, (_, index) => ({
            title: `Week burst event ${index + 1}`,
            deadline: "2026-10-06T10:00:00-07:00",
        })),
    );

    await page.setViewportSize({ width: 1024, height: 900 });
    await page.locator('[data-calendar-view="timeGridWeek"]').click();
    await page.locator('[data-calendar-nav="next"]').click();

    const badge = page.locator("#task-calendar .fc-timegrid-more-link").first();
    await expect(badge).toBeVisible();
    await badge.click();
    await expect(page.locator("#task-calendar .fc-popover")).toBeVisible();

    // Mobile forces month view; week-view popovers must not survive either.
    await resizeBurst(
        page,
        [
            { width: 639, height: 844 },
            { width: 390, height: 844 },
        ],
        { monthRows: 6, popovers: 0 },
    );
});

test("settles after orientationchange while a popover is open", async ({
    page,
}) => {
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    await seedAndOpenCalendar(
        page,
        Array.from({ length: 14 }, (_, index) => ({
            title: `Rotation event ${index + 1}`,
            deadline: `2026-10-06T${8 + index}:00:00-07:00`,
        })),
    );

    await page.setViewportSize({ width: 1024, height: 900 });
    await page
        .locator('#task-calendar .fc-daygrid-day[data-date="2026-10-06"] .fc-daygrid-more-link')
        .click();
    await expect(page.locator("#task-calendar .fc-popover")).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    await dispatchOrientationChange(page);
    await expectCalendarSettled(page, { popovers: 0 });

    // A closed popover is not restored when the screen widens again.
    // The desktop harness is active once the view has settled.
    await page.setViewportSize({ width: 1440, height: 900 });
    await expectCalendarSettled(page, { passive: false, popovers: 0 });
});
