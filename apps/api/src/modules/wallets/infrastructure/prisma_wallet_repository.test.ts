import assert from "node:assert/strict";
import { test } from "node:test";
import type { PrismaClient } from "../../../generated/prisma/client.js";
import { PrismaWalletRepository } from "./prisma_wallet_repository.js";

test("returns Wallet balance and cumulative allocation totals from one snapshot", async () => {
  const aggregateCalls: Array<Record<string, unknown>> = [];
  const walletRecord = {
    id: "wallet-1",
    userId: "user-1",
    name: "Emergency",
    category: "EMERGENCY",
    targetAmount: 2000,
    description: null,
    currency: "NGN",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    ledgerAccount: { id: "account-1" },
  };
  const transactionClient = {
    wallet: {
      async findFirst(args: { where: Record<string, unknown> }) {
        assert.deepEqual(args.where, {
          id: "wallet-1",
          userId: "user-1",
          deletedAt: null,
        });
        return walletRecord;
      },
    },
    ledgerEntry: {
      async groupBy() {
        return [
          {
            ledgerAccountId: "account-1",
            direction: "CREDIT",
            _sum: { amount: 120000n },
          },
          {
            ledgerAccountId: "account-1",
            direction: "DEBIT",
            _sum: { amount: 25000n },
          },
        ];
      },
      async aggregate(args: { where: Record<string, unknown> }) {
        aggregateCalls.push(args.where);
        return {
          _sum: { amount: aggregateCalls.length === 1 ? 120000n : 25000n },
        };
      },
    },
  };
  let isolationLevel: unknown;
  const prisma = {
    async $transaction<T>(
      operation: (transaction: typeof transactionClient) => Promise<T>,
      options: { isolationLevel?: unknown },
    ) {
      isolationLevel = options.isolationLevel;
      return operation(transactionClient);
    },
  } as unknown as PrismaClient;
  const repository = new PrismaWalletRepository(prisma);

  const details = await repository.findDetailsById("user-1", "wallet-1");

  assert.equal(details?.wallet.balance, "950.00");
  assert.deepEqual(details?.activitySummary, {
    totalAllocated: "1200.00",
    totalMovedBack: "250.00",
  });
  assert.deepEqual(aggregateCalls, [
    {
      ledgerAccountId: "account-1",
      direction: "CREDIT",
      transaction: {
        is: { status: "POSTED", type: "WALLET_ALLOCATION" },
      },
    },
    {
      ledgerAccountId: "account-1",
      direction: "DEBIT",
      transaction: {
        is: { status: "POSTED", type: "WALLET_RETURN" },
      },
    },
  ]);
  assert.equal(isolationLevel, "RepeatableRead");
});
