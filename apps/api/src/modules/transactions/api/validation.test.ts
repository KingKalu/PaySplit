import assert from "node:assert/strict";
import { test } from "node:test";
import { transactionHistoryQuerySchema } from "./validation.js";

test("parses supported transaction filters and pagination defaults", () => {
  assert.deepEqual(
    transactionHistoryQuerySchema.parse({
      type: "WALLET_ALLOCATION",
      status: "POSTED",
      destinationId: "123e4567-e89b-12d3-a456-426614174000",
      startDate: "2026-12-01",
      endDate: "2026-12-31",
      search: "  rent  ",
    }),
    {
      type: "WALLET_ALLOCATION",
      status: "POSTED",
      destinationId: "123e4567-e89b-12d3-a456-426614174000",
      startDate: "2026-12-01",
      endDate: "2026-12-31",
      search: "rent",
      page: 1,
      limit: 50,
    },
  );
});

test("parses wallet direction filters and requires a wallet ID", () => {
  const walletId = "123e4567-e89b-12d3-a456-426614174000";
  assert.deepEqual(
    transactionHistoryQuerySchema.parse({
      walletId,
      direction: "OUT",
      page: "2",
    }),
    {
      walletId,
      direction: "OUT",
      page: 2,
      limit: 50,
    },
  );
  assert.equal(
    transactionHistoryQuerySchema.safeParse({ direction: "IN" }).success,
    false,
  );
});

test("rejects invalid date order, destination IDs, and pagination", () => {
  assert.equal(
    transactionHistoryQuerySchema.safeParse({
      startDate: "2026-12-31",
      endDate: "2026-12-01",
    }).success,
    false,
  );
  assert.equal(
    transactionHistoryQuerySchema.safeParse({ destinationId: "not-a-uuid" })
      .success,
    false,
  );
  assert.equal(
    transactionHistoryQuerySchema.safeParse({ limit: "101" }).success,
    false,
  );
});
