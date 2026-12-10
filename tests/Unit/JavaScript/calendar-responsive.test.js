import assert from "node:assert/strict";
import test from "node:test";
import {
    POPOVER_REPOSITION_DELAY_MS,
    responsiveOptions,
} from "../../../resources/js/calendar/responsive.js";

test("mobile width uses dot rows and auto height", () => {
    assert.deepEqual(responsiveOptions(320), {
        isMobile: true,
        dayMaxEvents: 3,
        dayHeaderFormat: { weekday: "short" },
        height: "auto",
    });
    assert.equal(responsiveOptions(639).isMobile, true);
});

test("tablet width uses fit folding and sized height", () => {
    assert.deepEqual(responsiveOptions(640), {
        isMobile: false,
        dayMaxEvents: true,
        dayHeaderFormat: { weekday: "short" },
        height: "100%",
    });
    assert.equal(POPOVER_REPOSITION_DELAY_MS, 150);
});
