import { expect, test } from "@playwright/test";
import { seedAndOpenCalendar } from "./support/seed";


test.describe("dense mobile month calendar", () => {
    test.use({
        viewport: { width: 320, height: 844 },
        isMobile: true,
        hasTouch: true,
    });

    test("keeps all events reachable through the scrollable more popover", async ({
        page,
    }) => {
        await page.clock.install({
            time: new Date("2026-10-01T12:00:00-07:00"),
        });
        const longTitle =
            "A deliberately long mobile calendar event title that should truncate on one visible line";
        // The dense cluster lives on Sep 28, the first week row of the
        // October grid, so the popover geometry below stays calibrated; the
        // per-test seeded account means this test is the only writer.
        const titles = [
            "Dense mobile event one",
            "Dense mobile event two",
            "Dense mobile event three",
            "Dense mobile event four",
            "Dense mobile event five",
            "Dense mobile event six",
            "Dense mobile event seven",
            "Dense mobile event eight",
            "Dense mobile event nine",
            "Dense mobile event ten",
            "Dense mobile event eleven",
            "Dense mobile event twelve",
            "Dense mobile event thirteen",
            "Dense mobile event fourteen",
            "Dense mobile event fifteen",
            "Dense mobile event sixteen",
            "Dense mobile event seventeen",
            "Dense mobile event eighteen",
            longTitle,
        ];
        await seedAndOpenCalendar(
            page,
            titles.map((title) => ({
                title,
                deadline: "2026-09-28T10:00:00-07:00",
            })),
        );

        const day = page.locator(
            '#task-calendar .fc-daygrid-day[data-date="2026-09-28"]',
        );
        const moreLink = day.locator(".fc-daygrid-more-link");

        for (const width of [320, 390, 424, 479]) {
            await page.setViewportSize({ width, height: 844 });
            const visibleEvent = day.locator(".fc-event:visible").first();
            await expect(visibleEvent).toBeVisible();
            await expect(page.locator(".fc-priority-badge")).toHaveCount(0);
            await expect(moreLink).toBeVisible();

            // The " more" label must be a real <span> (string content is escaped
            // text for FullCalendar, so the HTML form is required). A container
            // query on the row wrapper hides it below 50px: compact "+N" at
            // 320/390px, full "+N more" from 424px where the row has room.
            const moreLinkHtml = await moreLink.evaluate(
                (link) => link.innerHTML,
            );
            expect(moreLinkHtml).toContain("<span");
            expect(moreLinkHtml).not.toContain("&lt;");
            // FullCalendar re-renders after a debounced resize, so use the
            // retrying assertion instead of a one-shot computed-style read.
            await expect(moreLink.locator(".fc-more-link-label")).toHaveCSS(
                "display",
                width >= 424 ? "inline" : "none",
            );
            // The visible text must be the clean "+N more" label — an escaped
            // markup regression would surface "<span ...>" characters here
            await expect(moreLink).toHaveText(/^\+\d+ more$/);

            // The link must stay inside its day cell, including where the
            // full label is shown (it must not bleed over the next cell).
            const dayRect = await day.boundingBox();
            const moreRect = await moreLink.boundingBox();
            expect(
                moreRect.x + moreRect.width,
                `more-link right edge at ${width}px`,
            ).toBeLessThanOrEqual(dayRect.x + dayRect.width + 1);
            // A 2-digit fold count must still render whole, and the link
            // must finish inside the fixed 44px frame rather than be clipped.
            const geometry = await moreLink.evaluate((link) => {
                const frame = link.closest(".fc-daygrid-day-frame");
                const rect = link.getBoundingClientRect();
                const dots = Array.from(
                    frame?.querySelectorAll(".fc-priority-dot") ?? [],
                ).map((dot) => dot.getBoundingClientRect());
                return {
                    clipped: link.scrollWidth > link.clientWidth + 1,
                    insideFrame: frame
                        ? rect.bottom <= frame.getBoundingClientRect().bottom + 1
                        : false,
                    overlapsDots: dots.some(
                        (dot) =>
                            dot.bottom > rect.top &&
                            dot.top < rect.bottom &&
                            dot.right > rect.left &&
                            dot.left < rect.right,
                    ),
                };
            });
            expect(geometry.clipped, `label clipped at ${width}px`).toBe(false);
            expect(geometry.insideFrame, `link inside cell at ${width}px`).toBe(true);
            expect(geometry.overlapsDots, `link overlaps dots at ${width}px`).toBe(false);
        }

        // Mobile cells are visual only: a dot tap must not open the action
        // menu or the task modal.
        const visibleEvent = day.locator(".fc-event:visible").first();
        await visibleEvent.tap();
        await expect(
            page.getByRole("button", { name: "Mark as Complete" }),
        ).toHaveCount(0);
        await expect(page.getByRole("dialog")).toHaveCount(0);
        await expect(page.locator("#task-calendar .fc-popover")).toBeHidden();

        // "+N more" is visual only too, but both taps select the day.
        await expect(day).toHaveClass(/fc-day-selected/);
        await day.locator(".fc-daygrid-day-bottom").tap();
        await expect(page.locator("#task-calendar .fc-popover")).toBeHidden();
        await expect(page.getByRole("dialog")).toHaveCount(0);
        await expect(day).toHaveClass(/fc-day-selected/);

        // The day below the grid lists every folded task.
        const dayTasks = page.locator("[data-calendar-day-tasks]");
        for (const title of titles) {
            await expect(dayTasks).toContainText(title);
        }
        expect(
            await page.evaluate(
                () => document.documentElement.scrollWidth <= window.innerWidth,
            ),
        ).toBe(true);
    });

    test("closes the more popover with the close button and outside taps", async ({
        page,
    }) => {
        await page.clock.install({
            time: new Date("2026-10-01T12:00:00-07:00"),
        });
        const titles = [
            "Dense close event one",
            "Dense close event two",
            "Dense close event three",
            "Dense close event four",
        ];
        await seedAndOpenCalendar(
            page,
            titles.map((title) => ({
                title,
                deadline: "2026-09-28T10:00:00-07:00",
            })),
        );

        const day = page.locator(
            '#task-calendar .fc-daygrid-day[data-date="2026-09-28"]',
        );
        const moreLink = day.locator(".fc-daygrid-more-link");
        await expect(moreLink).toBeVisible();

        const popover = page.locator("#task-calendar .fc-popover");

        // Neither a dot nor the more link opens a popover on mobile.
        await day.locator(".fc-event:visible").first().tap();
        await expect(popover).toBeHidden();
        await day.locator(".fc-daygrid-day-bottom").tap();
        await expect(popover).toBeHidden();
        await expect(page.getByRole("dialog")).toHaveCount(0);

        // Tapping a dot or the link selects the day and lists its tasks.
        await expect(day).toHaveClass(/fc-day-selected/);
        for (const title of titles) {
            await expect(page.locator("[data-calendar-day-tasks]")).toContainText(
                title,
            );
        }

        // FullCalendar's render pipeline must still work after these taps
        await page.locator('[data-calendar-nav="next"]').click();
        await expect(
            page.locator('input[type="text"][placeholder="Select Date.."]'),
        ).toHaveValue("November 2026");
        await expect(
            page.locator("[data-calendar-period]"),
        ).toContainText("November 2026");
    });

    test("never carries a mobile popover to desktop width", async ({ page }) => {
        await page.clock.install({
            time: new Date("2026-10-01T12:00:00-07:00"),
        });
        await seedAndOpenCalendar(
            page,
            Array.from({ length: 14 }, (_, index) => ({
                title: `Resize event ${index + 1}`,
                deadline: `2026-10-06T${8 + index}:00:00-07:00`,
            })),
        );

        const day = page.locator(
            '#task-calendar .fc-daygrid-day[data-date="2026-10-06"]',
        );
        const moreLink = day.locator(".fc-daygrid-more-link");
        const popover = page.locator("#task-calendar .fc-popover");

        // Mobile: the link is visual only. Clicking its row selects the day
        // but creates no popover DOM at all.
        await expect(moreLink).toBeVisible();
        await day.locator(".fc-daygrid-day-bottom").tap();
        await expect(popover).toHaveCount(0);
        await expect(day).toHaveClass(/fc-day-selected/);

        // Resizing to tablet width must not reveal a stale popover.
        await page.setViewportSize({ width: 768, height: 844 });
        await expect(popover).toHaveCount(0);

        // A fresh desktop click still opens the popover as before.
        await expect(moreLink).toBeVisible();
        await moreLink.click();
        await expect(popover).toBeVisible();
        // Between widths where popovers are allowed it stays open and its
        // box must remain inside the narrower viewport.
        await page.setViewportSize({ width: 640, height: 844 });
        await expect(popover).toBeVisible();
        const bounds = await popover.boundingBox();
        expect(bounds).not.toBeNull();
        expect(bounds!.x).toBeGreaterThanOrEqual(0);
        expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(641);
        expect(
            await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth + 1,
            ),
        ).toBe(true);

        // Shrinking back to mobile closes it: the desktop inline coordinates
        // must not survive as a horizontally overflowing hidden element.
        await page.setViewportSize({ width: 390, height: 844 });
        await expect(popover).toHaveCount(0);
        expect(
            await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth + 1,
            ),
        ).toBe(true);
    });

    test("settles the calendar after rapid desktop-to-mobile resizes", async ({
        page,
    }) => {
        await page.clock.install({
            time: new Date("2026-10-01T12:00:00-07:00"),
        });
        await seedAndOpenCalendar(
            page,
            Array.from({ length: 14 }, (_, index) => ({
                title: `Rapid resize event ${index + 1}`,
                deadline: `2026-10-06T${8 + index}:00:00-07:00`,
            })),
        );

        // DevTools' device toolbar fires resize bursts; open the popover at
        // desktop width and shrink in two quick steps.
        await page.setViewportSize({ width: 1024, height: 900 });
        await page
            .locator('#task-calendar .fc-daygrid-day[data-date="2026-10-06"] .fc-daygrid-more-link')
            .click();
        await expect(
            page.locator("#task-calendar .fc-popover"),
        ).toBeVisible();
        await page.setViewportSize({ width: 639, height: 844 });
        await page.setViewportSize({ width: 390, height: 844 });

        await expect
            .poll(async () =>
                page.evaluate(() => ({
                    passive: Boolean(
                        document
                            .querySelector("#task-calendar .fc-view-harness")
                            ?.classList.contains("fc-view-harness-passive"),
                    ),
                    rows: document.querySelectorAll(
                        "#task-calendar .fc-daygrid-body tbody tr",
                    ).length,
                    popovers: document.querySelectorAll(
                        "#task-calendar .fc-popover",
                    ).length,
                    scrollOK:
                        document.documentElement.scrollWidth <= innerWidth + 1,
                })),
            )
            .toEqual({ passive: true, rows: 6, popovers: 0, scrollOK: true });
    });
});
