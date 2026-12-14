import assert from "node:assert/strict";
import { test } from "node:test";
import type { PrismaClient } from "../../../generated/prisma/client.js";
import type { LedgerTransactionDraft } from "../domain/interfaces.js";
import { PrismaLedgerRepository } from "./prisma_ledger_repository.js";

const now = new Date("2026-12-14T00:00:00.000Z");
const transaction: LedgerTransactionDraft = {
  userId: "user-1",
  reference: "txn_00000000000000000000000000000001",
  type: "BENEFICIARY_TRANSFER",
  status: "POSTED",
  currency: "NGN",
  beneficiaryId: "beneficiary-1",
  entries: [
    { accountId: "salary-account", direction: "DEBIT", amount: 125000n },
    { accountId: "provider-clearing", direction: "CREDIT", amount: 125000n },
  ],
};

const transactionRecord = {
  id: "transaction-1",
  userId: transaction.userId,
  reference: transaction.reference,
  type: transaction.type,
  status: transaction.status,
  currency: transaction.currency,
  description: null,
  reversalOfId: null,
  beneficiaryId: transaction.beneficiaryId,
  createdAt: now,
  updatedAt: now,
  postedAt: now,
};

test("persists balanced entries with verified account and beneficiary ownership", async () => {
  let createdData: Record<string, unknown> | undefined;
  const transactionClient = {
    beneficiary: {
      async findFirst(args: { where: Record<string, unknown> }) {
        assert.deepEqual(args.where, {
          id: "beneficiary-1",
          userId: "user-1",
          deletedAt: null,
        });
        return { id: "beneficiary-1" };
      },
    },
    ledgerAccount: {
      async findMany(args: { where: Record<string, unknown> }) {
        assert.deepEqual(args.where, {
          id: { in: ["salary-account", "provider-clearing"] },
        });
        return [
          {
            id: "salary-account",
            userId: "user-1",
            type: "SALARY_ACCOUNT",
            currency: "NGN",
            wallet: null,
            salaryAccount: { userId: "user-1" },
          },
          {
            id: "provider-clearing",
            userId: null,
            type: "PROVIDER_CLEARING",
            currency: "NGN",
            wallet: null,
            salaryAccount: null,
          },
        ];
      },
    },
    ledgerTransaction: {
      async create(args: { data: Record<string, unknown> }) {
        createdData = args.data;
        return transactionRecord;
      },
    },
  };
  const prisma = {
    async $transaction<T>(
      operation: (transaction: typeof transactionClient) => Promise<T>,
    ) {
      return operation(transactionClient);
    },
  } as unknown as PrismaClient;
  const repository = new PrismaLedgerRepository(prisma);

  const result = await repository.create(transaction);

  assert.equal(result.reference, transaction.reference);
  assert.equal(result.beneficiaryId, "beneficiary-1");
  assert.deepEqual(createdData?.entries, {
    create: transaction.entries.map((entry) => ({
      ledgerAccountId: entry.accountId,
      direction: entry.direction,
      amount: entry.amount,
    })),
  });
  assert.equal(createdData?.beneficiaryId, "beneficiary-1");
});

test("rejects cross-user ledger accounts before writing a transaction", async () => {
  let createCalled = false;
  const transactionClient = {
    beneficiary: {
      async findFirst() {
        return { id: "beneficiary-1" };
      },
    },
    ledgerAccount: {
      async findMany() {
        return [
          {
            id: "salary-account",
            userId: "user-2",
            type: "SALARY_ACCOUNT",
            currency: "NGN",
            wallet: null,
            salaryAccount: { userId: "user-2" },
          },
          {
            id: "provider-clearing",
            userId: null,
            type: "PROVIDER_CLEARING",
            currency: "NGN",
            wallet: null,
            salaryAccount: null,
          },
        ];
      },
    },
    ledgerTransaction: {
      async create() {
        createCalled = true;
        return transactionRecord;
      },
    },
  };
  const prisma = {
    async $transaction<T>(
      operation: (transaction: typeof transactionClient) => Promise<T>,
    ) {
      return operation(transactionClient);
    },
  } as unknown as PrismaClient;
  const repository = new PrismaLedgerRepository(prisma);

  await assert.rejects(repository.create(transaction), /another user/);
  assert.equal(createCalled, false);
});

test("rejects beneficiary references the transaction user does not own", async () => {
  let createCalled = false;
  const transactionClient = {
    beneficiary: {
      async findFirst() {
        return null;
      },
    },
    ledgerAccount: {
      async findMany() {
        return [];
      },
    },
    ledgerTransaction: {
      async create() {
        createCalled = true;
        return transactionRecord;
      },
    },
  };
  const prisma = {
    async $transaction<T>(
      operation: (transaction: typeof transactionClient) => Promise<T>,
    ) {
      return operation(transactionClient);
    },
  } as unknown as PrismaClient;
  const repository = new PrismaLedgerRepository(prisma);

  await assert.rejects(
    repository.create(transaction),
    /unknown or unauthorized Beneficiary/,
  );
  assert.equal(createCalled, false);
});

test("posts only pending transactions using an atomic status transition", async () => {
  const updateArgs: Array<{
    where: Record<string, unknown>;
    data: Record<string, unknown>;
  }> = [];
  const transactionClient = {
    ledgerTransaction: {
      async findUnique() {
        return {
          ...transactionRecord,
          status: "PENDING",
          entries: transaction.entries.map((entry) => ({
            ledgerAccountId: entry.accountId,
            direction: entry.direction,
            amount: entry.amount,
          })),
        };
      },
      async updateMany(args: {
        where: Record<string, unknown>;
        data: Record<string, unknown>;
      }) {
        updateArgs.push(args);
        return { count: 1 };
      },
      async findUniqueOrThrow() {
        return transactionRecord;
      },
    },
  };
  const prisma = {
    async $transaction<T>(
      operation: (transaction: typeof transactionClient) => Promise<T>,
    ) {
      return operation(transactionClient);
    },
  } as unknown as PrismaClient;
  const repository = new PrismaLedgerRepository(prisma);

  const result = await repository.postPendingTransaction(transaction.reference);

  assert.equal(result?.status, "POSTED");
  assert.deepEqual(updateArgs[0].where, {
    id: "transaction-1",
    status: "PENDING",
  });
  assert.equal(updateArgs[0].data.status, "POSTED");
  assert.ok(updateArgs[0].data.postedAt instanceof Date);
});
