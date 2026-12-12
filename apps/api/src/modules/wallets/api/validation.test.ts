import assert from "node:assert/strict";
import { test } from "node:test";
import { createWalletSchema, updateWalletSchema } from "./validation.js";

test("accepts supported Wallet fields and normalizes target amount", () => {
  const result = createWalletSchema.parse({
    name: "  Emergency  ",
    category: "EMERGENCY",
    targetAmount: 1250.5,
    description: "  Rainy day fund  ",
  });

  assert.deepEqual(result, {
    name: "Emergency",
    category: "EMERGENCY",
    targetAmount: "1250.5",
    description: "Rainy day fund",
  });
});

test("rejects non-positive or over-precision target amounts", () => {
  for (const targetAmount of [
    "0",
    "0.00",
    "-1",
    "1.001",
    "100000000000000000",
  ]) {
    assert.equal(
      createWalletSchema.safeParse({
        name: "Savings",
        category: "SAVINGS",
        targetAmount,
      }).success,
      false,
    );
  }
});

test("allows clearing the target and description", () => {
  assert.deepEqual(
    updateWalletSchema.parse({ targetAmount: null, description: null }),
    { targetAmount: null, description: null },
  );
});

test("rejects empty updates and unknown fields", () => {
  assert.equal(updateWalletSchema.safeParse({}).success, false);
  assert.equal(
    updateWalletSchema.safeParse({ balance: "1000.00" }).success,
    false,
  );
});
