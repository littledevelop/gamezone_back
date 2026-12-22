const test = require("node:test");
const assert = require("node:assert/strict");

const { isMembershipCurrent } = require("./membershipStatus");

test("treats a membership as current through its expiry date", () => {
    assert.equal(
        isMembershipCurrent(
            { status: "active", expiry_date: "2026-11-28" },
            "2026-11-28"
        ),
        true
    );
});

test("does not treat an active but expired membership as current", () => {
    assert.equal(
        isMembershipCurrent(
            { status: "active", expiry_date: "2026-11-27" },
            "2026-11-28"
        ),
        false
    );
});

test("does not treat a cancelled membership as current", () => {
    assert.equal(
        isMembershipCurrent(
            { status: "cancelled", expiry_date: "2026-12-01" },
            "2026-11-28"
        ),
        false
    );
});
