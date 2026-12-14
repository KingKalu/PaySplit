import assert from "node:assert/strict";
import { test } from "node:test";
import type { PrismaClient } from "../../../generated/prisma/client.js";
import type { Beneficiary } from "../domain/interfaces.js";
import { PrismaBeneficiaryRepository } from "./prisma_beneficiary_repository.js";

test("scopes reads, updates, and soft deletion by owner and active status", async () => {
  const beneficiary: Beneficiary = {
    id: "beneficiary-1",
    userId: "owner-1",
    name: "Jane",
    category: "FAMILY",
    bankCode: "044",
    bankName: "Access Bank",
    accountNumber: "0123456789",
    accountName: "Jane Doe",
    paymentNarration: null,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  };
  const findManyWhere: Record<string, unknown>[] = [];
  const findFirstWhere: Record<string, unknown>[] = [];
  const updateWhere: Record<string, unknown>[] = [];
  const updateData: Record<string, unknown>[] = [];
  const deletedRules: Record<string, unknown>[] = [];

  const transactionClient = {
    beneficiary: {
      async updateMany(args: {
        where: Record<string, unknown>;
        data: Record<string, unknown>;
      }) {
        updateWhere.push(args.where);
        updateData.push(args.data);
        return { count: 1 };
      },
      async findFirst(args: { where: Record<string, unknown> }) {
        findFirstWhere.push(args.where);
        return beneficiary;
      },
    },
    splitRule: {
      async deleteMany(args: { where: Record<string, unknown> }) {
        deletedRules.push(args.where);
        return { count: 1 };
      },
    },
  };
  const prisma = {
    beneficiary: {
      async findMany(args: { where: Record<string, unknown> }) {
        findManyWhere.push(args.where);
        return [beneficiary];
      },
      async findFirst(args: { where: Record<string, unknown> }) {
        findFirstWhere.push(args.where);
        return beneficiary;
      },
      async updateMany(args: {
        where: Record<string, unknown>;
        data: Record<string, unknown>;
      }) {
        updateWhere.push(args.where);
        updateData.push(args.data);
        return { count: 1 };
      },
    },
    async $transaction<T>(
      operation: (transaction: typeof transactionClient) => Promise<T>,
    ) {
      return operation(transactionClient);
    },
  } as unknown as PrismaClient;
  const repository = new PrismaBeneficiaryRepository(prisma);

  assert.deepEqual(await repository.findAllByUserId("owner-1"), [beneficiary]);
  assert.deepEqual(findManyWhere[0], { userId: "owner-1", deletedAt: null });

  assert.deepEqual(
    await repository.findById("owner-1", beneficiary.id),
    beneficiary,
  );
  const ownedActiveWhere = {
    id: beneficiary.id,
    userId: "owner-1",
    deletedAt: null,
  };
  assert.deepEqual(findFirstWhere[0], ownedActiveWhere);

  assert.deepEqual(
    await repository.updateById("owner-1", beneficiary.id, {
      name: "Updated",
    }),
    beneficiary,
  );
  assert.deepEqual(updateWhere[0], ownedActiveWhere);
  assert.deepEqual(findFirstWhere[1], ownedActiveWhere);

  assert.equal(
    await repository.softDeleteById("owner-1", beneficiary.id),
    true,
  );
  assert.deepEqual(updateWhere[1], ownedActiveWhere);
  assert.ok(updateData[1].deletedAt instanceof Date);
  assert.deepEqual(deletedRules, [
    { userId: "owner-1", beneficiaryId: beneficiary.id },
  ]);
});

test("sums only posted successful allocations owned by the user", async () => {
  let aggregateArgs: Record<string, unknown> | undefined;
  const prisma = {
    splitAllocation: {
      async aggregate(args: Record<string, unknown>) {
        aggregateArgs = args;
        return { _sum: { actualAmount: 12500n } };
      },
    },
  } as unknown as PrismaClient;
  const repository = new PrismaBeneficiaryRepository(prisma);

  assert.equal(
    await repository.sumSuccessfulTransfersByUserId("owner-1", "beneficiary-1"),
    12500n,
  );
  assert.deepEqual(aggregateArgs, {
    where: {
      beneficiaryId: "beneficiary-1",
      status: "SUCCEEDED",
      execution: { is: { userId: "owner-1" } },
      ledgerTransaction: {
        is: { type: "BENEFICIARY_TRANSFER", status: "POSTED" },
      },
    },
    _sum: { actualAmount: true },
  });
});
