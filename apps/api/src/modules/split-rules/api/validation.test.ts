import assert from "node:assert/strict";
import { test } from "node:test";
import { createSplitRuleSchema, updateSplitRuleSchema } from "./validation.js";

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

test("accepts a partial configuration update", () => {
  const result = updateSplitRuleSchema.safeParse({
    name: "Monthly rent",
    priority: 2,
  });
  assert.equal(result.success, true);
});

test("rejects allocation updates that do not include both fields", () => {
  const result = updateSplitRuleSchema.safeParse({
    allocationValue: "120",
  });
  assert.equal(result.success, false);
});

test("validates the allocation range during updates", () => {
  const result = updateSplitRuleSchema.safeParse({
    allocationMethod: "PERCENTAGE",
    allocationValue: "100.01",
  });
  assert.equal(result.success, false);
});

test("requires a complete destination when changing it", () => {
  const result = updateSplitRuleSchema.safeParse({
    walletId: "44444444-4444-4444-8444-444444444444",
  });
  assert.equal(result.success, false);
});

test("rejects empty rule updates", () => {
  const result = updateSplitRuleSchema.safeParse({});
  assert.equal(result.success, false);
});
