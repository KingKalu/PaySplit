import assert from "node:assert/strict";
import { test } from "node:test";
import type { PrismaClient } from "../../../generated/prisma/client.js";
import type { CreateSalaryAccountWebhookEvent } from "../domain/interfaces.js";
import { PrismaSalaryAccountRepository } from "./prisma_salary_account_repository.js";

const paymentEvent: CreateSalaryAccountWebhookEvent = {
  provider: "hepaid",
  providerEventId: "event-1",
  eventType: "virtual_account.credited",
  mode: "Live",
  providerReference: "salary-reference",
  providerAccountId: "provider-account-1",
  providerTransactionId: "provider-transaction-1",
  transactionReference: "credit-reference",
  transactionStatus: "Succeeded",
  amount: 10_000n,
  amountPaid: 9_900n,
  fee: 100n,
  currency: "NGN",
  eventCreatedAt: new Date("2026-01-01T00:00:00.000Z"),
  paidAt: new Date("2026-01-01T00:00:00.000Z"),
};

const salaryAccountRecord = {
  id: "salary-account-1",
  userId: "user-1",
  provider: "hepaid",
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  ledgerAccount: {
    id: "salary-ledger-1",
    userId: "user-1",
    salaryAccountId: "salary-account-1",
    type: "SALARY_ACCOUNT",
    currency: "NGN",
  },
};

test("derives salary balances from posted entries only", async () => {
  let where: Record<string, unknown> | undefined;
  const prisma = {
    salaryAccount: {
      async findMany() {
        return [
          {
            id: "salary-account-1",
            userId: "user-1",
            ledgerAccount: { id: "ledger-account-1" },
          },
        ];
      },
    },
    ledgerEntry: {
      async groupBy(args: { where: Record<string, unknown> }) {
        where = args.where;
        return [
          {
            ledgerAccountId: "ledger-account-1",
            direction: "CREDIT",
            _sum: { amount: 1500n },
          },
          {
            ledgerAccountId: "ledger-account-1",
            direction: "DEBIT",
            _sum: { amount: 200n },
          },
        ];
      },
    },
  } as unknown as PrismaClient;
  const repository = new PrismaSalaryAccountRepository(prisma);

  const [account] = await repository.findByUserIdWithBalances("user-1");

  assert.deepEqual(where, {
    ledgerAccountId: { in: ["ledger-account-1"] },
    transaction: { is: { status: "POSTED" } },
  });
  assert.equal(account.balance, "13.00");
});

test("shows one virtual account balance across its bank-account aliases", async () => {
  const prisma = {
    salaryAccount: {
      async findMany() {
        return [
          {
            id: "salary-account-1",
            provider: "hepaid",
            providerReference: "salary-reference",
            providerAccountId: "provider-account-1",
            ledgerAccount: { id: "ledger-account-1" },
          },
          {
            id: "salary-account-2",
            provider: "hepaid",
            providerReference: "salary-reference",
            providerAccountId: "provider-account-1",
            ledgerAccount: { id: "ledger-account-2" },
          },
        ];
      },
    },
    ledgerEntry: {
      async groupBy() {
        return [
          {
            ledgerAccountId: "ledger-account-1",
            direction: "CREDIT",
            _sum: { amount: 1500n },
          },
          {
            ledgerAccountId: "ledger-account-2",
            direction: "CREDIT",
            _sum: { amount: 500n },
          },
          {
            ledgerAccountId: "ledger-account-1",
            direction: "DEBIT",
            _sum: { amount: 200n },
          },
        ];
      },
    },
  } as unknown as PrismaClient;
  const repository = new PrismaSalaryAccountRepository(prisma);

  const accounts = await repository.findByUserIdWithBalances("user-1");

  assert.deepEqual(
    accounts.map((account) => account.balance),
    ["18.00", "18.00"],
  );
});

test("posts a confirmed salary payment once and stores its provider record", async () => {
  let ledgerTransactionData: Record<string, unknown> | undefined;
  let salaryPaymentData: Record<string, unknown> | undefined;
  let webhookEventData: Record<string, unknown> | undefined;
  const transaction = {
    salaryPayment: {
      async findMany() {
        return [];
      },
      async create({ data }: { data: Record<string, unknown> }) {
        salaryPaymentData = data;
      },
    },
    salaryAccountWebhookEvent: {
      async findMany() {
        return [];
      },
      async createMany({ data }: { data: Record<string, unknown> }) {
        webhookEventData = data;
        return { count: 1 };
      },
    },
    salaryAccount: {
      async findMany() {
        return [salaryAccountRecord];
      },
    },
    ledgerAccount: {
      async upsert() {
        return {
          id: "provider-clearing-ledger",
          userId: null,
          walletId: null,
          salaryAccountId: null,
          type: "PROVIDER_CLEARING",
          currency: "NGN",
        };
      },
    },
    ledgerTransaction: {
      async create({ data }: { data: Record<string, unknown> }) {
        ledgerTransactionData = data;
        return { id: "ledger-transaction-1" };
      },
    },
  };
  const prisma = {
    async $transaction<T>(
      callback: (client: typeof transaction) => Promise<T>,
    ) {
      return callback(transaction);
    },
  } as unknown as PrismaClient;
  const repository = new PrismaSalaryAccountRepository(prisma);

  assert.equal(await repository.confirmIncomingPayment(paymentEvent), true);

  const ledgerEntries = ledgerTransactionData?.entries as {
    create: Array<{
      ledgerAccountId: string;
      direction: string;
      amount: bigint;
    }>;
  };
  assert.equal(ledgerTransactionData?.type, "SALARY_RECEIPT");
  assert.equal(ledgerTransactionData?.status, "POSTED");
  assert.deepEqual(ledgerEntries.create, [
    {
      ledgerAccountId: "provider-clearing-ledger",
      direction: "DEBIT",
      amount: paymentEvent.amountPaid,
    },
    {
      ledgerAccountId: "salary-ledger-1",
      direction: "CREDIT",
      amount: paymentEvent.amountPaid,
    },
  ]);
  assert.equal(webhookEventData?.providerEventId, paymentEvent.providerEventId);
  assert.equal(salaryPaymentData?.ledgerTransactionId, "ledger-transaction-1");
  assert.equal(salaryPaymentData?.amount, paymentEvent.amount);
  assert.equal(salaryPaymentData?.amountPaid, paymentEvent.amountPaid);
  assert.equal(salaryPaymentData?.fee, paymentEvent.fee);
});

test("does not post duplicate salary payment events", async () => {
  let writes = 0;
  const transaction = {
    salaryPayment: {
      async findMany() {
        return [
          {
            ...paymentEvent,
            id: "salary-payment-1",
            userId: "user-1",
            salaryAccountId: "salary-account-1",
            ledgerTransactionId: "ledger-transaction-1",
            confirmedAt: paymentEvent.eventCreatedAt,
            createdAt: paymentEvent.eventCreatedAt,
          },
        ];
      },
    },
  };
  const prisma = {
    async $transaction<T>(
      callback: (client: typeof transaction) => Promise<T>,
    ) {
      return callback(transaction);
    },
  } as unknown as PrismaClient;
  const repository = new PrismaSalaryAccountRepository(prisma);

  const result = await repository.confirmIncomingPayment(paymentEvent);
  writes += result ? 1 : 0;

  assert.equal(result, false);
  assert.equal(writes, 0);
});

test("rejects reused salary payment identifiers with conflicting amounts", async () => {
  const transaction = {
    salaryPayment: {
      async findMany() {
        return [
          {
            ...paymentEvent,
            amountPaid: paymentEvent.amountPaid + 1n,
          },
        ];
      },
    },
  };
  const prisma = {
    async $transaction<T>(
      callback: (client: typeof transaction) => Promise<T>,
    ) {
      return callback(transaction);
    },
  } as unknown as PrismaClient;
  const repository = new PrismaSalaryAccountRepository(prisma);

  await assert.rejects(
    repository.confirmIncomingPayment(paymentEvent),
    /idempotency key was reused/,
  );
});

test("does not post confirmed payments for unknown provider accounts", async () => {
  let ledgerWrites = 0;
  const transaction = {
    salaryPayment: {
      async findMany() {
        return [];
      },
    },
    salaryAccountWebhookEvent: {
      async findMany() {
        return [];
      },
      async createMany() {
        return { count: 1 };
      },
    },
    salaryAccount: {
      async findMany() {
        return [];
      },
    },
    ledgerAccount: {
      async upsert() {
        ledgerWrites += 1;
        throw new Error("should not be called");
      },
    },
    ledgerTransaction: {
      async create() {
        ledgerWrites += 1;
        throw new Error("should not be called");
      },
    },
  };
  const prisma = {
    async $transaction<T>(
      callback: (client: typeof transaction) => Promise<T>,
    ) {
      return callback(transaction);
    },
  } as unknown as PrismaClient;
  const repository = new PrismaSalaryAccountRepository(prisma);

  await assert.rejects(
    repository.confirmIncomingPayment(paymentEvent),
    /No salary account matches/,
  );
  assert.equal(ledgerWrites, 0);
});

test("returns user-scoped salary payment history with pagination", async () => {
  let paymentWhere: Record<string, unknown> | undefined;
  let countWhere: Record<string, unknown> | undefined;
  const transaction = {
    salaryPayment: {
      async count({ where }: { where: Record<string, unknown> }) {
        countWhere = where;
        return 3;
      },
      async findMany(args: {
        where: Record<string, unknown>;
        skip: number;
        take: number;
      }) {
        paymentWhere = args.where;
        assert.equal(args.skip, 2);
        assert.equal(args.take, 2);
        return [];
      },
    },
  };
  const prisma = {
    async $transaction<T>(
      callback: (client: typeof transaction) => Promise<T>,
    ) {
      return callback(transaction);
    },
  } as unknown as PrismaClient;
  const repository = new PrismaSalaryAccountRepository(prisma);

  const history = await repository.findPaymentsByUserId("user-2", 2, 2);

  assert.deepEqual(paymentWhere, { userId: "user-2" });
  assert.deepEqual(countWhere, { userId: "user-2" });
  assert.deepEqual(history, {
    payments: [],
    page: 2,
    limit: 2,
    total: 3,
    totalPages: 2,
  });
});
