import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createWalletSchema,
  updateWalletSchema,
  walletMovementSchema,
} from "./validation.js";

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

test("parses movement amounts as exact minor units", () => {
  assert.deepEqual(
    walletMovementSchema.parse({
      amount: "1250.5",
      idempotencyKey: "b2b4d7ba-a271-4eaf-93d6-71578a367b94",
    }),
    {
      amount: 125050n,
      idempotencyKey: "b2b4d7ba-a271-4eaf-93d6-71578a367b94",
    },
  );
});

test("rejects invalid movement amounts and idempotency keys", () => {
  for (const amount of [
    "0",
    "0.00",
    "-1",
    "1.001",
    "01.00",
    "92233720368547758.08",
    1.25,
  ]) {
    assert.equal(
      walletMovementSchema.safeParse({
        amount,
        idempotencyKey: "b2b4d7ba-a271-4eaf-93d6-71578a367b94",
      }).success,
      false,
    );
  }
  assert.equal(
    walletMovementSchema.safeParse({
      amount: "1.00",
      idempotencyKey: "not-a-uuid",
    }).success,
    false,
  );
});
