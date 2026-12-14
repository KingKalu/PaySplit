import assert from "node:assert/strict";
import { test } from "node:test";
import { calculateAllocationPlan, summarizeExecution } from "./policy.js";
import type { AllocationRule } from "./policy.js";

const rule = (
  id: string,
  allocationMethod: AllocationRule["allocationMethod"],
  allocationValue: string,
  priority: number,
  createdAt = new Date("2026-01-01T00:00:00Z"),
): AllocationRule => ({
  id,
  name: id,
  destinationType: "WALLET",
  walletId: id,
  beneficiaryId: null,
  allocationMethod,
  allocationValue,
  priority,
  createdAt,
  destination: { id, name: id, currency: "NGN", ledgerAccountId: id },
});

test("calculates percentages from the original amount in priority order", () => {
  const plan = calculateAllocationPlan(
    [
      rule("percentage", "PERCENTAGE", "50", 2),
      rule("fixed", "FIXED_AMOUNT", "60", 1),
    ],
    10_000n,
    10_000n,
    "NGN",
  );

  assert.deepEqual(
    plan.map(({ rule: allocationRule, requestedAmount, status }) => ({
      id: allocationRule.id,
      requestedAmount,
      status,
    })),
    [
      { id: "fixed", requestedAmount: 6_000n, status: "PENDING" },
      { id: "percentage", requestedAmount: 5_000n, status: "SKIPPED" },
    ],
  );
});

test("uses creation time and id to break priority ties", () => {
  const plan = calculateAllocationPlan(
    [
      rule("later", "FIXED_AMOUNT", "1", 1, new Date("2026-01-02T00:00:00Z")),
      rule("first", "FIXED_AMOUNT", "1", 1),
    ],
    500n,
    150n,
    "NGN",
  );

  assert.deepEqual(
    plan.map(({ rule: allocationRule, status }) => [allocationRule.id, status]),
    [
      ["first", "PENDING"],
      ["later", "SKIPPED"],
    ],
  );
});

test("floors fractional minor units without overallocating", () => {
  const plan = calculateAllocationPlan(
    [rule("small", "PERCENTAGE", "33.33", 1)],
    1n,
    1n,
    "NGN",
  );

  assert.equal(plan[0].requestedAmount, 0n);
  assert.equal(plan[0].status, "SKIPPED");
});

test("summarizes skipped funds as remaining and terminal failures distinctly", () => {
  const skipped = summarizeExecution(1_000n, 1_000n, [
    {
      destinationType: "WALLET",
      status: "SKIPPED",
      requestedAmount: 1_200n,
      actualAmount: null,
    },
  ]);
  assert.equal(skipped.status, "SUCCEEDED");
  assert.equal(skipped.remainingAmount, 1_000n);
  assert.equal(skipped.skippedAmount, 1_200n);

  const failed = summarizeExecution(1_000n, 1_000n, [
    {
      destinationType: "BENEFICIARY",
      status: "FAILED",
      requestedAmount: 500n,
      actualAmount: null,
    },
  ]);
  assert.equal(failed.status, "FAILED");
  assert.equal(failed.remainingAmount, 1_000n);
});
