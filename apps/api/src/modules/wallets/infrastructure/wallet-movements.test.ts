import assert from "node:assert/strict";
import { test } from "node:test";
import type { PrismaClient } from "../../../generated/prisma/client.js";
import { HttpError } from "../../../core/http/error-handler.js";
import { PrismaWalletRepository } from "./prisma_wallet_repository.js";

const walletId = "wallet-1";
const salaryAccountId = "salary-account-1";
const idempotencyKey = "b2b4d7ba-a271-4eaf-93d6-71578a367b94";

const createMovementRecord = (amount: bigint) => ({
  id: "movement-1",
  reference: "txn_movement_1",
  type: "WALLET_RETURN",
  status: "POSTED",
  currency: "NGN",
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  postedAt: new Date("2026-01-01T00:00:00.000Z"),
  entries: [
    {
      direction: "DEBIT",
      amount,
      ledgerAccount: { walletId, salaryAccountId: null },
    },
    {
      direction: "CREDIT",
      amount,
      ledgerAccount: { walletId: null, salaryAccountId },
    },
  ],
});

const createRepository = (options?: {
  balance?: bigint;
  existing?: ReturnType<typeof createMovementRecord> | null;
  eligible?: boolean;
  pending?: { id: string } | null;
  salaryAccountExists?: boolean;
  uniqueConflict?: boolean;
}) => {
  let createdData: Record<string, unknown> | null = null;
  let isolationLevel: unknown;
  let eligibilityCalls = 0;
  const record = createMovementRecord(15000n);

  const transactionClient = {
    ledgerTransaction: {
      async findUnique() {
        return options?.existing ?? null;
      },
      async findFirst() {
        return options?.pending ?? null;
      },
      async create(args: { data: Record<string, unknown> }) {
        if (options?.uniqueConflict) {
          throw Object.assign(new Error("Unique constraint failed"), {
            code: "P2002",
          });
        }
        createdData = args.data;
        return record;
      },
    },
    wallet: {
      async findFirst() {
        return {
          id: walletId,
          name: "Emergency",
          currency: "NGN",
          ledgerAccount: { id: "wallet-ledger-1", currency: "NGN" },
        };
      },
    },
    user: {
      async findUnique() {
        eligibilityCalls += 1;
        return {
          emailVerified: options?.eligible !== false,
          kycVerifications: [
            { status: options?.eligible === false ? "PENDING" : "VERIFIED" },
          ],
        };
      },
    },
    salaryAccount: {
      async findFirst() {
        return options?.salaryAccountExists === false
          ? null
          : {
              id: salaryAccountId,
              provisioningStatus: "ACTIVE",
              ledgerAccount: {
                id: "salary-ledger-1",
                currency: "NGN",
              },
            };
      },
    },
    ledgerEntry: {
      async groupBy() {
        return [
          { direction: "CREDIT", _sum: { amount: options?.balance ?? 50000n } },
          { direction: "DEBIT", _sum: { amount: 10000n } },
        ];
      },
    },
    async $queryRaw() {
      return [];
    },
  };
  const prisma = {
    async $transaction<T>(
      operation: (transaction: typeof transactionClient) => Promise<T>,
      optionsArg: { isolationLevel?: unknown },
    ) {
      isolationLevel = optionsArg.isolationLevel;
      return operation(transactionClient);
    },
    ledgerTransaction: {
      async findUnique() {
        return options?.existing ?? (options?.uniqueConflict ? record : null);
      },
    },
  } as unknown as PrismaClient;

  return {
    repository: new PrismaWalletRepository(prisma),
    get createdData() {
      return createdData;
    },
    get isolationLevel() {
      return isolationLevel;
    },
    get eligibilityCalls() {
      return eligibilityCalls;
    },
  };
};

test("posts a balanced, serializable internal Wallet return", async () => {
  const harness = createRepository();
  const movement = await harness.repository.moveToSalary(
    "user-1",
    walletId,
    15000n,
    idempotencyKey,
  );

  assert.equal(movement.amount, "150.00");
  assert.equal(movement.walletId, walletId);
  assert.equal(movement.salaryAccountId, salaryAccountId);
  assert.equal(movement.status, "POSTED");
  assert.equal(movement.settlement, "INTERNAL_LEDGER_ONLY");
  assert.equal(harness.isolationLevel, "Serializable");
  assert.ok(harness.createdData);
  assert.equal(harness.createdData["type"], "WALLET_RETURN");
  assert.equal(harness.createdData["status"], "POSTED");
  assert.equal(harness.createdData["idempotencyKey"], idempotencyKey);
  const entries = harness.createdData["entries"] as {
    create: Array<{ direction: string; amount: bigint }>;
  };
  assert.deepEqual(
    entries.create.map(({ direction, amount }) => [direction, amount]),
    [
      ["DEBIT", 15000n],
      ["CREDIT", 15000n],
    ],
  );
});

test("rejects a movement larger than the available Wallet balance", async () => {
  const { repository, createdData } = createRepository({ balance: 20000n });

  await assert.rejects(
    repository.moveToSalary("user-1", walletId, 15000n, idempotencyKey),
    (error: unknown) => error instanceof HttpError && error.status === 409,
  );
  assert.equal(createdData, null);
});

test("rejects movements while the Wallet has pending ledger transactions", async () => {
  const { repository } = createRepository({ pending: { id: "pending-1" } });

  await assert.rejects(
    repository.moveToSalary("user-1", walletId, 15000n, idempotencyKey),
    (error: unknown) => error instanceof HttpError && error.status === 409,
  );
});

test("replays an identical idempotent movement without rechecking eligibility", async () => {
  const { repository, eligibilityCalls, createdData } = createRepository({
    existing: createMovementRecord(15000n),
  });

  const movement = await repository.moveToSalary(
    "user-1",
    walletId,
    15000n,
    idempotencyKey,
  );

  assert.equal(movement.reference, "txn_movement_1");
  assert.equal(eligibilityCalls, 0);
  assert.equal(createdData, null);
});

test("rejects reusing an idempotency key with a different movement amount", async () => {
  const { repository } = createRepository({
    existing: createMovementRecord(15000n),
  });

  await assert.rejects(
    repository.moveToSalary("user-1", walletId, 20000n, idempotencyKey),
    (error: unknown) => error instanceof HttpError && error.status === 409,
  );
});

test("recovers a concurrent duplicate through the database idempotency constraint", async () => {
  const harness = createRepository({
    uniqueConflict: true,
  });

  const movement = await harness.repository.moveToSalary(
    "user-1",
    walletId,
    15000n,
    idempotencyKey,
  );

  assert.equal(movement.reference, "txn_movement_1");
  assert.equal(harness.eligibilityCalls, 1);
  assert.equal(harness.createdData, null);
});

test("requires verified financial eligibility and an active salary account", async () => {
  const ineligible = createRepository({ eligible: false });
  await assert.rejects(
    ineligible.repository.moveToSalary(
      "user-1",
      walletId,
      15000n,
      idempotencyKey,
    ),
    (error: unknown) => error instanceof HttpError && error.status === 403,
  );

  const missingSalaryAccount = createRepository({
    salaryAccountExists: false,
  });
  await assert.rejects(
    missingSalaryAccount.repository.moveToSalary(
      "user-1",
      walletId,
      15000n,
      idempotencyKey,
    ),
    (error: unknown) => error instanceof HttpError && error.status === 409,
  );
});
