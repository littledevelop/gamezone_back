const test = require("node:test");
const assert = require("node:assert/strict");

const { getDateInTimeZone } = require("./dateOnly");

test("formats a date using the requested timezone across a day boundary", () => {
    assert.equal(
        getDateInTimeZone(
            new Date("2026-11-28T19:00:00.000Z"),
            "Asia/Kolkata"
        ),
        "2026-11-29"
    );
});
