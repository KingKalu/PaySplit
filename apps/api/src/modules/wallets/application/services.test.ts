import assert from "node:assert/strict";
import { test } from "node:test";
import { HttpError } from "../../../core/http/error-handler.js";
import type { Wallet, WalletRepository } from "../domain/interfaces.js";
import { WalletService } from "./services.js";

const wallet: Wallet = {
  id: "wallet-1",
  userId: "user-1",
  name: "Emergency",
  category: "EMERGENCY",
  targetAmount: "1000.00",
  description: null,
  currency: "NGN",
  balance: "0.00",
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
};

const createRepository = (
  overrides: Partial<WalletRepository> = {},
): WalletRepository => ({
  async create(userId, input) {
    return { ...wallet, ...input, userId };
  },
  async findAllByUserId() {
    return [wallet];
  },
  async findById() {
    return wallet;
  },
  async findDetailsById() {
    return {
      wallet,
      activitySummary: { totalAllocated: "0.00", totalMovedBack: "0.00" },
    };
  },
  async moveToSalary() {
    return {
      id: "movement-1",
      reference: "txn_movement_1",
      walletId: wallet.id,
      salaryAccountId: "salary-account-1",
      amount: "150.00",
      currency: "NGN",
      status: "POSTED",
      settlement: "INTERNAL_LEDGER_ONLY",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      postedAt: new Date("2026-01-01T00:00:00.000Z"),
    };
  },
  async updateById(_userId, _walletId, update) {
    return { ...wallet, ...update };
  },
  async deleteIfSafe() {
    return "DELETED";
  },
  ...overrides,
});

test("creates a Wallet for the authenticated owner", async () => {
  const service = new WalletService(createRepository());

  const result = await service.create("user-2", {
    name: "Savings",
    category: "SAVINGS",
    targetAmount: "2500.00",
  });

  assert.equal(result.userId, "user-2");
  assert.equal(result.targetAmount, "2500.00");
  assert.equal(result.balance, "0.00");
});

test("returns 404 when a Wallet is not owned by the requested user", async () => {
  const service = new WalletService(
    createRepository({
      async findById() {
        return null;
      },
    }),
  );

  await assert.rejects(
    service.get("another-user", wallet.id),
    (error: unknown) => error instanceof HttpError && error.status === 404,
  );
});

test("returns a Wallet with its complete ledger activity summary", async () => {
  const service = new WalletService(
    createRepository({
      async findDetailsById() {
        return {
          wallet,
          activitySummary: {
            totalAllocated: "1250.00",
            totalMovedBack: "250.00",
          },
        };
      },
    }),
  );

  assert.deepEqual(await service.getDetails("user-1", wallet.id), {
    wallet,
    activitySummary: {
      totalAllocated: "1250.00",
      totalMovedBack: "250.00",
    },
  });
});

test("forwards Wallet return movements to the repository", async () => {
  let received: unknown[] = [];
  const service = new WalletService(
    createRepository({
      async moveToSalary(...args) {
        received = args;
        return {
          id: "movement-1",
          reference: "txn_movement_1",
          walletId: wallet.id,
          salaryAccountId: "salary-account-1",
          amount: "150.00",
          currency: "NGN",
          status: "POSTED",
          settlement: "INTERNAL_LEDGER_ONLY",
          createdAt: new Date("2026-01-01T00:00:00.000Z"),
          postedAt: new Date("2026-01-01T00:00:00.000Z"),
        };
      },
    }),
  );

  const movement = await service.moveToSalary(
    "user-1",
    wallet.id,
    15000n,
    "b2b4d7ba-a271-4eaf-93d6-71578a367b94",
  );

  assert.equal(movement.amount, "150.00");
  assert.deepEqual(received, [
    "user-1",
    wallet.id,
    15000n,
    "b2b4d7ba-a271-4eaf-93d6-71578a367b94",
  ]);
});

test("returns 404 when Wallet details are not owned by the requested user", async () => {
  const service = new WalletService(
    createRepository({
      async findDetailsById() {
        return null;
      },
    }),
  );

  await assert.rejects(
    service.getDetails("another-user", wallet.id),
    (error: unknown) => error instanceof HttpError && error.status === 404,
  );
});

test("returns 404 when updating a Wallet outside the user's ownership", async () => {
  const service = new WalletService(
    createRepository({
      async updateById() {
        return null;
      },
    }),
  );

  await assert.rejects(
    service.update("another-user", wallet.id, { name: "Changed" }),
    (error: unknown) => error instanceof HttpError && error.status === 404,
  );
});

test("prevents deleting Wallets with balances or pending transactions", async () => {
  for (const result of ["NON_ZERO_BALANCE", "PENDING_TRANSACTIONS"] as const) {
    const service = new WalletService(
      createRepository({
        async deleteIfSafe() {
          return result;
        },
      }),
    );

    await assert.rejects(
      service.delete("user-1", wallet.id),
      (error: unknown) => error instanceof HttpError && error.status === 409,
    );
  }
});

test("returns 404 when deleting a Wallet outside the user's ownership", async () => {
  const service = new WalletService(
    createRepository({
      async deleteIfSafe() {
        return "NOT_FOUND";
      },
    }),
  );

  await assert.rejects(
    service.delete("another-user", wallet.id),
    (error: unknown) => error instanceof HttpError && error.status === 404,
  );
});
