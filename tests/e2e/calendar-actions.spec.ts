import { expect, test } from "@playwright/test";
import { signInAndOpenCalendar } from "./support/calendar";

test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
});

// Touch devices hide the ⋮ trigger everywhere (calendar.css shared touch
// rule): a chip tap opens the action menu (Edit / Mark as Complete / Delete)
// at the tap point, and the menu's Edit item opens the task modal. These
// specs pin that flow, its completion/delete effects, and the unchanged
// desktop-parity entries (right-click menu, in-modal actions).
test("routes touch event taps through the action menu and the task modal", async ({
    page,
}) => {
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    await signInAndOpenCalendar(page);

    await page.getByRole("button", { name: "Create Task" }).click();
    const createDialog = page.getByRole("dialog");
    await createDialog.getByLabel("Title").fill("Touch action test task");
    await createDialog.getByLabel("Priority").selectOption("high");
    await createDialog.getByLabel("Deadline").fill("2026-10-02T10:00");
    const createTask = page.waitForResponse((response) =>
        response.url().includes("/livewire/update"),
    );
    await createDialog.getByRole("button", { name: "Create" }).click();
    await createTask;

    const task = page
        .locator("#task-calendar .fc-event")
        .filter({ hasText: "Touch action test task" });
    await expect
        .poll(() =>
            task.evaluate(
                (event) =>
                    event instanceof HTMLElement && Boolean(event._tippy),
            ),
        )
        .toBe(false);

    await expect(task.locator(".fc-priority-badge")).toHaveCount(0);
    await expect(task.locator(".fc-priority-dot")).toBeVisible();
    await expect(task.locator(".fc-event-title")).toHaveText(
        "Touch action test task",
    );
    await expect(task.locator(".fc-event-time")).toBeHidden();

    // The ⋮ trigger is hidden on touch — the dot event anchor is the tap
    // surface (the mobile month view renders priority dots, not chips)
    await expect(task.locator(".fc-event-actions-trigger")).toBeHidden();

    // Dot tap → action menu; the menu's Edit item opens the task modal
    await task.tap();
    await expect(
        page.getByRole("button", { name: "Edit", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Edit", exact: true }).tap();
    const editDialog = page.getByRole("dialog");
    await expect(editDialog.getByLabel("Title")).toHaveValue(
        "Touch action test task",
    );

    // Completion still works through the modal's own buttons
    const modalCompletion = page.waitForResponse((response) =>
        response.url().includes("/livewire/update"),
    );
    await editDialog.getByRole("button", { name: "Mark complete" }).click();
    await modalCompletion;
    await expect(
        editDialog.getByRole("button", { name: "Mark incomplete" }),
    ).toBeVisible();
    // Completion is signaled by the dot row's completed class (muted title in
    // the popover, dimmed dot in the cell) — the dot fill keeps its color
    await expect(task.locator(".fc-dot-event")).toHaveClass(
        /fc-event-completed/,
    );
    await expect(task.locator(".fc-event-title")).toHaveCSS(
        "text-decoration-line",
        "line-through",
    );

    const modalIncompletion = page.waitForResponse((response) =>
        response.url().includes("/livewire/update"),
    );
    await editDialog
        .getByRole("button", { name: "Mark incomplete" })
        .click();
    await modalIncompletion;
    await expect(task.locator(".fc-dot-event")).not.toHaveClass(
        /fc-event-completed/,
    );
    await editDialog.getByRole("button", { name: "Close modal" }).click();
    await expect(editDialog).toBeHidden();

    // Mark as Complete / Incomplete directly from the action menu
    await task.tap();
    const markComplete = page.getByRole("button", { name: "Mark as Complete" });
    await expect(markComplete).toBeVisible();
    const menuCompletion = page.waitForResponse((response) =>
        response.url().includes("/livewire/update"),
    );
    await markComplete.tap();
    await menuCompletion;
    await expect(task.locator(".fc-dot-event")).toHaveClass(
        /fc-event-completed/,
    );

    await task.tap();
    const markIncomplete = page.getByRole("button", {
        name: "Mark as Incomplete",
    });
    await expect(markIncomplete).toBeVisible();
    const menuIncompletion = page.waitForResponse((response) =>
        response.url().includes("/livewire/update"),
    );
    await markIncomplete.tap();
    await menuIncompletion;
    await expect(task.locator(".fc-dot-event")).not.toHaveClass(
        /fc-event-completed/,
    );

    // The right-click menu (desktop parity) still opens over the dot event
    await task.click({ button: "right" });
    await expect(
        page.getByRole("button", { name: "Edit", exact: true }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(
        page.getByRole("button", { name: "Edit", exact: true }),
    ).toBeHidden();

    // Delete through the menu's confirm dialog
    await task.tap();
    await page.getByRole("button", { name: "Delete", exact: true }).tap();
    await expect(
        page.getByRole("heading", { name: "Delete Task" }),
    ).toBeVisible();
    const deletion = page.waitForResponse((response) =>
        response.url().includes("/livewire/update"),
    );
    await page
        .getByRole("button", { name: "Delete", exact: true })
        .last()
        .tap();
    await deletion;
    await expect(task).toHaveCount(0);
});

test("opens the action menu for mobile taps in cells and the more popover", async ({
    page,
}) => {
    await page.setViewportSize({ width: 639, height: 844 });
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    await signInAndOpenCalendar(page);

    const title = "Mobile event opens action menu";
    await page.getByRole("button", { name: "Create Task" }).click();
    const createDialog = page.getByRole("dialog");
    await createDialog.getByLabel("Title").fill(title);
    await createDialog.getByLabel("Deadline").fill("2026-10-02T10:00");
    const creation = page.waitForResponse((response) =>
        response.url().includes("/livewire/update"),
    );
    await createDialog.getByRole("button", { name: "Create" }).click();
    await creation;
    await expect(createDialog).toBeHidden();

    for (const [additionalTitle, hour] of [
        ["Popover event two", "11:00"],
        ["Popover event three", "12:00"],
        // Four events: the mobile month view folds at MOBILE_DOT_MAX_EVENTS
        // = 3 dot rows, so a fourth event is what renders the "+N more" link
        ["Popover event four", "13:00"],
    ]) {
        await page.getByRole("button", { name: "Create Task" }).click();
        const dialog = page.getByRole("dialog");
        await dialog.getByLabel("Title").fill(additionalTitle);
        await dialog.getByLabel("Deadline").fill(`2026-10-02T${hour}`);
        const creation = page.waitForResponse((response) =>
            response.url().includes("/livewire/update"),
        );
        await dialog.getByRole("button", { name: "Create" }).click();
        await creation;
        await expect(dialog).toBeHidden();
    }

    const event = page
        .locator("#task-calendar .fc-event")
        .filter({ hasText: title });
    await expect(event.locator(".fc-priority-dot")).toBeVisible();
    await expect(event.locator(".fc-event-title")).toHaveText(title);

    // Touch hides the in-cell ⋮ at every width — the dot event tap opens
    // the action menu (the title assertion above still reads the hidden
    // node's text; the mobile cell renders dots, not chips)
    const actions = event.getByRole("button", {
        name: `Actions for ${title}`,
    });
    await expect(actions).toBeHidden();

    await event.tap();
    await expect(
        page.getByRole("button", { name: "Mark as Complete" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(
        page.getByRole("button", { name: "Mark as Complete" }),
    ).toBeHidden();

    // Edit through the menu opens the task modal
    await event.tap();
    await page.getByRole("button", { name: "Edit", exact: true }).tap();
    const editDialog = page.getByRole("dialog");
    await expect(editDialog.getByLabel("Title")).toHaveValue(title);
    await editDialog.getByRole("button", { name: "Close modal" }).click();
    await expect(editDialog).toBeHidden();

    const day = page.locator(
        '#task-calendar .fc-daygrid-day[data-date="2026-10-02"]',
    );
    await day.locator(".fc-daygrid-more-link").click();
    const popover = page.locator("#task-calendar .fc-popover");
    await expect(popover).toBeVisible();
    const popoverEvent = popover
        .locator(".fc-event")
        .filter({ hasText: "Popover event three" });
    // The popover row's ⋮ is hidden on touch too; the row tap opens the
    // same action menu
    await expect(
        popoverEvent.locator(".fc-event-actions-trigger"),
    ).toBeHidden();
    await popoverEvent.tap();
    await expect(
        page.getByRole("button", { name: "Mark as Complete" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Edit", exact: true }).tap();
    const popoverDialog = page.getByRole("dialog");
    await expect(popoverDialog.getByLabel("Title")).toHaveValue(
        "Popover event three",
    );
});

test("routes landscape tablet-width touch taps through the action menu", async ({
    page,
}) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    await signInAndOpenCalendar(page);

    await page.getByRole("button", { name: "Create Task" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Title").fill("Landscape touch action task");
    await dialog.getByLabel("Priority").selectOption("high");
    await dialog.getByLabel("Deadline").fill("2026-10-15T10:00");
    const creation = page.waitForResponse((response) =>
        response.url().includes("/livewire/update"),
    );
    await dialog.getByRole("button", { name: "Create" }).click();
    await creation;

    const task = page
        .locator('#task-calendar [data-date="2026-10-15"] .fc-event')
        .filter({ hasText: "Landscape touch action task" });
    await expect(task.locator(".fc-priority-badge")).toHaveCount(0);
    await expect(task.locator(".fc-priority-band")).toBeVisible();
    // No ⋮ tap target on touch at any width — the freed lane space belongs
    // to the title
    await expect(
        task.getByRole("button", {
            name: "Actions for Landscape touch action task",
        }),
    ).toBeHidden();

    await task.tap();
    await expect(
        page.getByRole("button", { name: "Mark as Complete" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Delete", exact: true }).tap();
    await expect(page.getByRole("heading", { name: "Delete Task" })).toBeVisible();
    const deletion = page.waitForResponse((response) =>
        response.url().includes("/livewire/update"),
    );
    await page
        .getByRole("button", { name: "Delete", exact: true })
        .last()
        .tap();
    await deletion;
    await expect(task).toHaveCount(0);
});

test("preserves selected priorities, event bands, and full legend labels", async ({
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.clock.install({
        time: new Date("2026-10-01T12:00:00-07:00"),
    });
    await signInAndOpenCalendar(page);

    const priorities = [
        {
            title: "High priority task",
            value: "high",
            label: "High",
            // The legend swatch resolves from the shared --color-priority-*
            // theme tokens (resources/css/app.css), same as the chip bands
            cls: "bg-priority-high",
            color: "rgb(249, 115, 22)", // orange-500
            day: "12",
        },
        {
            title: "Medium priority task",
            value: "medium",
            label: "Medium",
            cls: "bg-priority-medium",
            color: "rgb(59, 130, 246)", // blue-500
            day: "13",
        },
        {
            title: "Low priority task",
            value: "low",
            label: "Low",
            cls: "bg-priority-low",
            color: "rgb(148, 163, 184)", // slate-400
            day: "14",
        },
    ];

    for (const priority of priorities) {
        await page.getByRole("button", { name: "Create Task" }).click();
        const dialog = page.getByRole("dialog");
        await dialog.getByLabel("Title").fill(priority.title);
        await dialog.getByLabel("Priority").selectOption(priority.value);
        await dialog
            .getByLabel("Deadline")
            .fill(`2026-10-${priority.day}T10:00`);
        const creation = page.waitForResponse((response) =>
            response.url().includes("/livewire/update"),
        );
        await dialog.getByRole("button", { name: "Create" }).click();
        await creation;
        await expect(dialog).toBeHidden();
    }

    // The legend lives inside the command bar's filter popover
    await page.getByRole("button", { name: "Filters" }).click();

    for (const priority of priorities) {
        const event = page
            .locator(`#task-calendar [data-date="2026-10-${priority.day}"] .fc-event`)
            .filter({ hasText: priority.title });
        await expect(event.locator(".fc-priority-badge")).toHaveCount(0);
        await expect(event.locator(".fc-priority-dot")).toHaveCount(1);
        const legend = page.getByText("Priority:", { exact: true }).locator("..");
        const legendLabel = legend.getByText(priority.label, { exact: true });
        await expect(legendLabel).toBeVisible();
        const legendItem = legendLabel.locator("..");
        await expect(legendItem).toHaveText(priority.label);
        await expect(legendItem.locator("span.rounded-full")).toHaveClass(
            new RegExp(`${priority.cls}`),
        );
    }

    // Close the filter popover before resizing down, so the mobile bottom
    // sheet never intercepts the event taps below
    await page.getByRole("button", { name: "Filters" }).click();

    await page.setViewportSize({ width: 640, height: 844 });
    const mediumEvent = page
        .locator('#task-calendar [data-date="2026-10-13"] .fc-event')
        .filter({ hasText: "Medium priority task" });
    await mediumEvent.tap();
    await expect(
        page.getByRole("button", { name: "Mark as Complete" }),
    ).toBeVisible();

    await page.setViewportSize({ width: 1280, height: 900 });
    for (const priority of priorities) {
        const event = page
            .locator(`#task-calendar [data-date="2026-10-${priority.day}"] .fc-event`)
            .filter({ hasText: priority.title });
        await expect(event.locator(".fc-priority-band")).toBeVisible();
        await expect(event.locator(".fc-priority-badge")).toHaveCount(0);
        await expect(event.locator(".fc-priority-band")).toHaveCSS(
            "background-color",
            priority.color,
        );
    }
});
