import assert from "node:assert/strict";
import { test } from "node:test";
import type { PrismaClient } from "../../../generated/prisma/client.js";
import { PrismaTransactionRepository } from "./prisma_transaction_repository.js";

const createdAt = new Date("2026-12-10T12:00:00.000Z");
const record = {
  id: "transaction-1",
  reference: "txn_00000000000000000000000000000000",
  type: "BENEFICIARY_TRANSFER",
  status: "POSTED",
  description: "Monthly rent",
  currency: "NGN",
  createdAt,
  postedAt: createdAt,
  beneficiary: { id: "beneficiary-1", name: "Jane Doe" },
  entries: [
    {
      direction: "DEBIT",
      amount: 125000n,
      ledgerAccount: {
        walletId: null,
        salaryAccountId: "salary-account-1",
        wallet: null,
        salaryAccount: { bankName: "Example Bank" },
      },
    },
    {
      direction: "CREDIT",
      amount: 125000n,
      ledgerAccount: {
        walletId: null,
        salaryAccountId: null,
        wallet: null,
        salaryAccount: null,
      },
    },
  ],
};

test("filters history by destination type", async () => {
  const whereQueries: Record<string, unknown>[] = [];
  const transactionClient = {
    ledgerTransaction: {
      count: async ({ where }: { where: Record<string, unknown> }) => {
        whereQueries.push(where);
        return 0;
      },
      findMany: async ({ where }: { where: Record<string, unknown> }) => {
        whereQueries.push(where);
        return [];
      },
    },
  };
  const prisma = {
    $transaction: async (
      operation: (client: typeof transactionClient) => Promise<unknown>,
    ) => operation(transactionClient),
  } as unknown as PrismaClient;
  const repository = new PrismaTransactionRepository(prisma);

  await repository.findHistory("user-1", {
    destinationType: "WALLET",
    page: 1,
    limit: 10,
  });
  assert.deepEqual(whereQueries, [
    {
      userId: "user-1",
      AND: [
        {
          entries: {
            some: { ledgerAccount: { walletId: { not: null } } },
          },
        },
      ],
    },
    {
      userId: "user-1",
      AND: [
        {
          entries: {
            some: { ledgerAccount: { walletId: { not: null } } },
          },
        },
      ],
    },
  ]);

  whereQueries.length = 0;
  await repository.findHistory("user-1", {
    destinationType: "BENEFICIARY",
    page: 1,
    limit: 10,
  });
  assert.deepEqual(whereQueries, [
    { userId: "user-1", AND: [{ beneficiaryId: { not: null } }] },
    { userId: "user-1", AND: [{ beneficiaryId: { not: null } }] },
  ]);
});

test("combines destination and search filters and returns beneficiary details", async () => {
  const whereQueries: Record<string, unknown>[] = [];
  const transactionClient = {
    ledgerTransaction: {
      async count(args: { where: Record<string, unknown> }) {
        whereQueries.push(args.where);
        return 1;
      },
      async findMany(args: {
        where: Record<string, unknown>;
        skip: number;
        take: number;
      }) {
        whereQueries.push(args.where);
        assert.equal(args.skip, 0);
        assert.equal(args.take, 50);
        return [record];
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
  const repository = new PrismaTransactionRepository(prisma);

  const result = await repository.findHistory("user-1", {
    type: "BENEFICIARY_TRANSFER",
    status: "POSTED",
    destinationId: "beneficiary-1",
    startDate: "2026-12-01",
    endDate: "2026-12-31",
    search: "rent",
    page: 1,
    limit: 50,
  });

  assert.deepEqual(whereQueries[0], whereQueries[1]);
  assert.deepEqual(whereQueries[0], {
    userId: "user-1",
    type: "BENEFICIARY_TRANSFER",
    status: "POSTED",
    createdAt: {
      gte: new Date("2026-12-01T00:00:00.000Z"),
      lt: new Date("2027-01-01T00:00:00.000Z"),
    },
    AND: [
      {
        OR: [
          { beneficiaryId: "beneficiary-1" },
          {
            entries: {
              some: {
                direction: "CREDIT",
                ledgerAccount: {
                  OR: [
                    { walletId: "beneficiary-1" },
                    { salaryAccountId: "beneficiary-1" },
                  ],
                },
              },
            },
          },
        ],
      },
      {
        OR: [
          {
            reference: {
              contains: "rent",
              mode: "insensitive",
            },
          },
          {
            description: {
              contains: "rent",
              mode: "insensitive",
            },
          },
        ],
      },
    ],
  });
  assert.deepEqual(result.transactions[0], {
    id: record.id,
    reference: record.reference,
    type: record.type,
    status: record.status,
    description: record.description,
    currency: record.currency,
    amount: "1250.00",
    sources: [
      {
        id: "salary-account-1",
        type: "SALARY_ACCOUNT",
        name: "Example Bank",
      },
    ],
    destinations: [
      {
        id: "beneficiary-1",
        type: "BENEFICIARY",
        name: "Jane Doe",
      },
    ],
    createdAt,
    postedAt: createdAt,
  });
});

test("scopes transaction details to the authenticated user", async () => {
  const whereQueries: Record<string, unknown>[] = [];
  const prisma = {
    ledgerTransaction: {
      async findFirst(args: { where: Record<string, unknown> }) {
        whereQueries.push(args.where);
        return record;
      },
    },
  } as unknown as PrismaClient;
  const repository = new PrismaTransactionRepository(prisma);

  const transaction = await repository.findById("user-1", record.id);

  assert.deepEqual(whereQueries[0], {
    id: record.id,
    userId: "user-1",
  });
  assert.equal(transaction?.destinations[0].id, "beneficiary-1");
});

test("filters Wallet movement history by type, Wallet and ledger direction", async () => {
  const whereQueries: Record<string, unknown>[] = [];
  const transactionClient = {
    ledgerTransaction: {
      async count(args: { where: Record<string, unknown> }) {
        whereQueries.push(args.where);
        return 0;
      },
      async findMany(args: { where: Record<string, unknown> }) {
        whereQueries.push(args.where);
        return [];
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
  const repository = new PrismaTransactionRepository(prisma);

  await repository.findHistory("user-1", {
    type: "WALLET_RETURN",
    walletId: "wallet-1",
    direction: "OUT",
    page: 2,
    limit: 8,
  });

  assert.deepEqual(whereQueries[0], whereQueries[1]);
  assert.deepEqual(whereQueries[0], {
    userId: "user-1",
    type: "WALLET_RETURN",
    AND: [
      {
        entries: {
          some: {
            ledgerAccount: { walletId: "wallet-1" },
            direction: "DEBIT",
          },
        },
      },
    ],
  });
});

test("shows confirmed salary receipts as credits to the salary account", async () => {
  const salaryReceipt = {
    ...record,
    type: "SALARY_RECEIPT",
    beneficiary: null,
    entries: [
      {
        direction: "DEBIT",
        amount: 9900n,
        ledgerAccount: {
          walletId: null,
          salaryAccountId: null,
          wallet: null,
          salaryAccount: null,
        },
      },
      {
        direction: "CREDIT",
        amount: 9900n,
        ledgerAccount: {
          walletId: null,
          salaryAccountId: "salary-account-1",
          wallet: null,
          salaryAccount: { bankName: "Example Bank" },
        },
      },
    ],
  };
  const prisma = {
    ledgerTransaction: {
      async findFirst() {
        return salaryReceipt;
      },
    },
  } as unknown as PrismaClient;
  const repository = new PrismaTransactionRepository(prisma);

  const transaction = await repository.findById("user-1", record.id);

  assert.equal(transaction?.type, "SALARY_RECEIPT");
  assert.equal(transaction?.amount, "99.00");
  assert.deepEqual(transaction?.sources, []);
  assert.deepEqual(transaction?.destinations, [
    {
      id: "salary-account-1",
      type: "SALARY_ACCOUNT",
      name: "Example Bank",
    },
  ]);
});
