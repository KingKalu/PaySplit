import assert from "node:assert/strict";
import { test } from "node:test";
import type {
  CreateLedgerTransaction,
  LedgerRepository,
  LedgerTransactionRecord,
} from "../domain/interfaces.js";
import { LedgerService } from "./services.js";

const record: LedgerTransactionRecord = {
  id: "transaction-1",
  userId: "user-1",
  reference: "salary-1-wallet-1",
  type: "WALLET_ALLOCATION",
  status: "POSTED",
  currency: "NGN",
  description: null,
  reversalOfId: null,
  beneficiaryId: null,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  postedAt: new Date("2026-01-01T00:00:00.000Z"),
};

const balancedTransaction: CreateLedgerTransaction = {
  userId: "user-1",
  reference: record.reference,
  type: "WALLET_ALLOCATION",
  status: "POSTED",
  currency: "NGN",
  entries: [
    { accountId: "salary-account", direction: "DEBIT", amount: 125000n },
    { accountId: "wallet-account", direction: "CREDIT", amount: 125000n },
  ],
};

const createRepository = (): LedgerRepository => ({
  async create(transaction) {
    return {
      ...record,
      reference: transaction.reference,
      userId: transaction.userId,
    };
  },
  async postPendingTransaction() {
    return record;
  },
});

test("records balanced double-entry transactions", async () => {
  const result = await new LedgerService(createRepository()).record(
    balancedTransaction,
  );

  assert.equal(result.status, "POSTED");
  assert.equal(result.reference, balancedTransaction.reference);
});

test("generates a reference when a caller does not provide one", async () => {
  const result = await new LedgerService(createRepository()).record({
    ...balancedTransaction,
    reference: undefined,
  });

  assert.match(result.reference, /^txn_[0-9a-f]{32}$/);
});

test("rejects unbalanced, zero-value and duplicate-account entries", async () => {
  const service = new LedgerService(createRepository());
  const invalidTransactions: CreateLedgerTransaction[] = [
    {
      ...balancedTransaction,
      entries: [
        balancedTransaction.entries[0],
        { ...balancedTransaction.entries[1], amount: 1n },
      ],
    },
    {
      ...balancedTransaction,
      entries: [
        { ...balancedTransaction.entries[0], amount: 0n },
        { ...balancedTransaction.entries[1], amount: 0n },
      ],
    },
    {
      ...balancedTransaction,
      entries: [
        balancedTransaction.entries[0],
        { ...balancedTransaction.entries[1], accountId: "salary-account" },
      ],
    },
  ];

  for (const transaction of invalidTransactions) {
    await assert.rejects(service.record(transaction), Error);
  }
});

test("does not allow posted transactions without entries", async () => {
  const service = new LedgerService(createRepository());

  await assert.rejects(
    service.record({ ...balancedTransaction, entries: [] }),
    Error,
  );
});
