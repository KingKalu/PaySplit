import assert from "node:assert/strict";
import test from "node:test";
import {
  dashboardPeriodQuerySchema,
  recentLimitQuerySchema,
} from "./validation.js";

test("dashboard period accepts a valid inclusive range", () => {
  assert.deepEqual(
    dashboardPeriodQuerySchema.parse({
      startDate: "2026-12-01",
      endDate: "2026-12-31",
    }),
    {
      startDate: "2026-12-01",
      endDate: "2026-12-31",
    },
  );
});

test("dashboard period rejects a reversed range", () => {
  assert.throws(
    () =>
      dashboardPeriodQuerySchema.parse({
        startDate: "2026-12-31",
        endDate: "2026-12-01",
      }),
    /startDate/,
  );
});

test("recent dashboard limit is bounded", () => {
  assert.equal(recentLimitQuerySchema.parse({ limit: "5" }).limit, 5);
  assert.throws(() => recentLimitQuerySchema.parse({ limit: "51" }));
});
