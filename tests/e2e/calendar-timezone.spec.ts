import { expect, test } from "@playwright/test";
import { signInAndOpenCalendar } from "./support/calendar";
import { resetSpecUser, seedAndOpenCalendar } from "./support/seed";

test.beforeEach(async ({ page }) => {
    await resetSpecUser(page);
});

test("shows and drags a Tokyo deadline in Los Angeles local time", async ({
    page,
}) => {
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });

    await signInAndOpenCalendar(page);

    expect(
        await page.evaluate(
            () => Intl.DateTimeFormat().resolvedOptions().timeZone,
        ),
    ).toBe("America/Los_Angeles");

    const sourceCell = page.locator('.fc-daygrid-day[data-date="2026-10-01"]');
    const sourceEvent = sourceCell
        .locator(".fc-event")
        .filter({ hasText: "Timezone boundary task" });

    await expect(sourceEvent).toBeVisible();
    await expect(sourceEvent.locator(".fc-event-time")).toHaveText("8:30 AM");

    await sourceEvent.click();
    const deadlineInput = page.getByLabel("Deadline");
    await expect(deadlineInput).toHaveValue("2026-10-01T08:30");
    await page.getByRole("button", { name: "Update" }).click();
    await expect(deadlineInput).toBeHidden();

    await sourceCell
        .locator(".fc-event")
        .filter({ hasText: "Timezone boundary task" })
        .click();
    await expect(deadlineInput).toHaveValue("2026-10-01T08:30");

    const localBoundaryIso = "2026-10-02T06:30:00.000Z";
    const boundaryUpdate = page.waitForRequest(
        (request) =>
            request.url().includes("/livewire/update") &&
            Boolean(request.postData()?.includes(localBoundaryIso)),
    );
    await deadlineInput.fill("2026-10-01T23:30");
    expect((await boundaryUpdate).postData()).toContain(localBoundaryIso);
    await page.getByRole("button", { name: "Update" }).click();
    await expect(deadlineInput).toBeHidden();

    await sourceCell
        .locator(".fc-event")
        .filter({ hasText: "Timezone boundary task" })
        .click();
    await expect(deadlineInput).toHaveValue("2026-10-01T23:30");
    // Closing the modal fires a Livewire update whose response morphs the
    // page. Starting the drag before that morph lands makes the mousedown
    // hit a detached event element: the drop never registers and the
    // mouseup degenerates into a dateClick that opens the create-task
    // modal (observed in a trace as a flake under parallel CPU load).
    // Settle the roundtrip before reading any geometry.
    const closeUpdate = page.waitForResponse((response) =>
        response.url().includes("/livewire/update"),
    );
    await page.getByRole("button", { name: "Cancel" }).click();
    await closeUpdate;

    // Raw mouse-coordinate drags cannot retry on their own, so bound the
    // whole move: if a re-render slips in anyway, the drag never engages
    // and the mouseup opens the create-task modal instead. Retry a bounded
    // number of times, dismissing that modal between attempts, and let the
    // assertions below produce the real failure once exhausted.
    const movedEvent = page
        .locator('.fc-daygrid-day[data-date="2026-10-03"] .fc-event')
        .filter({ hasText: "Timezone boundary task" });

    for (let attempt = 1; attempt <= 3; attempt++) {
        const sourceBox = await sourceEvent.boundingBox();
        if (sourceBox === null) {
            // The event already left Oct 1 — an earlier attempt landed
            break;
        }
        const targetBox = await page
            .locator(
                '.fc-daygrid-day[data-date="2026-10-03"] .fc-daygrid-day-frame',
            )
            .boundingBox();
        expect(targetBox).not.toBeNull();

        await page.mouse.move(
            sourceBox.x + sourceBox.width / 2,
            sourceBox.y + sourceBox.height / 2,
        );
        await page.mouse.down();
        await page.mouse.move(
            targetBox!.x + targetBox!.width / 2,
            targetBox!.y + targetBox!.height / 2,
            { steps: 12 },
        );
        await page.mouse.up();

        try {
            await expect(movedEvent).toBeVisible({ timeout: 2500 });
            break;
        } catch {
            // The failed attempt may have opened the create-task modal via
            // a stray dateClick; Escape closes it client-side (no extra
            // Livewire morph to race the next attempt against)
            await page.keyboard.press("Escape");
            await expect(page.getByRole("dialog")).toBeHidden();
        }
    }

    await expect(movedEvent).toBeVisible();
    await expect(movedEvent.locator(".fc-event-time")).toHaveText("11:30 PM");

    await page.reload();

    const persistedEvent = page
        .locator('.fc-daygrid-day[data-date="2026-10-03"] .fc-event')
        .filter({ hasText: "Timezone boundary task" });

    await expect(persistedEvent).toBeVisible();
    await expect(persistedEvent.locator(".fc-event-time")).toHaveText(
        "11:30 PM",
    );
});

test("applies deterministic daylight-saving rules to local modal times", async ({
    page,
}) => {
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });

    // Own fixtures: this test used to depend on the previous test dragging
    // the shared spec-user's task to Oct 3, and could not run in isolation.
    await seedAndOpenCalendar(page, [
        {
            title: "Timezone boundary task",
            deadline: "2026-10-03T23:30:00-07:00",
            priority: "high",
        },
    ]);

    const event = page
        .locator('.fc-daygrid-day[data-date="2026-10-03"] .fc-event')
        .filter({ hasText: "Timezone boundary task" });
    await expect(event).toBeVisible();
    await event.click();

    const deadlineInput = page.getByLabel("Deadline");
    const springGapIso = "2026-03-08T10:30:00.000Z";
    const springUpdate = page.waitForRequest(
        (request) =>
            request.url().includes("/livewire/update") &&
            Boolean(request.postData()?.includes(springGapIso)),
    );
    await deadlineInput.fill("2026-03-08T02:30");
    expect((await springUpdate).postData()).toContain(springGapIso);
    await page.getByRole("button", { name: "Update" }).click();
    await expect(deadlineInput).toBeHidden();

    for (let month = 0; month < 7; month++) {
        await page.locator('[data-calendar-nav="prev"]').click();
    }

    const springEvent = page
        .locator('.fc-daygrid-day[data-date="2026-03-08"] .fc-event')
        .filter({ hasText: "Timezone boundary task" });
    await expect(springEvent).toBeVisible();
    await expect(springEvent.locator(".fc-event-time")).toHaveText("3:30 AM");

    await springEvent.click();
    const fallOverlapIso = "2026-11-01T08:30:00.000Z";
    const fallUpdate = page.waitForRequest(
        (request) =>
            request.url().includes("/livewire/update") &&
            Boolean(request.postData()?.includes(fallOverlapIso)),
    );
    await deadlineInput.fill("2026-11-01T01:30");
    expect((await fallUpdate).postData()).toContain(fallOverlapIso);
    await page.getByRole("button", { name: "Update" }).click();
    await expect(deadlineInput).toBeHidden();

    for (let month = 0; month < 8; month++) {
        await page.locator('[data-calendar-nav="next"]').click();
    }

    const fallEvent = page
        .locator('.fc-daygrid-day[data-date="2026-11-01"] .fc-event')
        .filter({ hasText: "Timezone boundary task" });
    await expect(fallEvent).toBeVisible();
    await expect(fallEvent.locator(".fc-event-time")).toHaveText("1:30 AM");
});
