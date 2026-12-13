import assert from "node:assert/strict";
import { test } from "node:test";
import { createSplitRuleSchema } from "./validation.js";

const walletRule = {
  name: "Rent and housing",
  destinationType: "WALLET",
  walletId: "44444444-4444-4444-8444-444444444444",
  allocationMethod: "FIXED_AMOUNT",
  allocationValue: "30000",
  priority: 1,
};

test("accepts a valid fixed-amount Wallet rule", () => {
  const result = createSplitRuleSchema.safeParse(walletRule);
  assert.equal(result.success, true);
});

test("rejects a percentage above 100", () => {
  const result = createSplitRuleSchema.safeParse({
    ...walletRule,
    allocationMethod: "PERCENTAGE",
    allocationValue: "100.01",
  });
  assert.equal(result.success, false);
});

test("rejects fixed amounts with more than two decimal places", () => {
  const result = createSplitRuleSchema.safeParse({
    ...walletRule,
    allocationValue: "30.001",
  });
  assert.equal(result.success, false);
});

test("rejects an invalid priority", () => {
  const result = createSplitRuleSchema.safeParse({
    ...walletRule,
    priority: 11,
  });
  assert.equal(result.success, false);
});

test("requires a destination that matches the destination type", () => {
  const result = createSplitRuleSchema.safeParse({
    ...walletRule,
    beneficiaryId: "44444444-4444-4444-8444-444444444444",
  });
  assert.equal(result.success, false);
});
