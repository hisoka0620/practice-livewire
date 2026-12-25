import assert from "node:assert/strict";
import test from "node:test";
import { noEventsCopy } from "../../../resources/js/calendar/overlays.js";

test("empty-period copy follows the displayed view", () => {
    assert.deepEqual(noEventsCopy("month"), {
        title: "No deadline tasks this month.",
        sub: "Try a different month or adjust your filters.",
    });
    assert.deepEqual(noEventsCopy("week"), {
        title: "No deadline tasks this week.",
        sub: "Try a different week or adjust your filters.",
    });
});
