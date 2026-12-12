import assert from "node:assert/strict";
import { test } from "node:test";
import { getTransactionDateRange } from "./policy.js";

test("builds an inclusive UTC date range for transaction history", () => {
  const range = getTransactionDateRange("2026-12-01", "2026-12-31");

  assert.equal(range?.gte?.toISOString(), "2026-12-01T00:00:00.000Z");
  assert.equal(range?.lt?.toISOString(), "2027-01-01T00:00:00.000Z");
});

test("supports a transaction date range with only one boundary", () => {
  assert.deepEqual(getTransactionDateRange("2026-02-28"), {
    gte: new Date("2026-02-28T00:00:00.000Z"),
  });
  assert.deepEqual(getTransactionDateRange(undefined, "2026-02-28"), {
    lt: new Date("2026-03-01T00:00:00.000Z"),
  });
});
