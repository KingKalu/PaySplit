import assert from "node:assert/strict";
import { test } from "node:test";
import type { PrismaClient } from "../../../generated/prisma/client.js";
import type { SplitRule } from "../domain/interfaces.js";
import { PrismaSplitRuleRepository } from "./prisma_split_rule_repository.js";

const rule: SplitRule = {
  id: "rule-1",
  userId: "owner-1",
  name: "Monthly rent",
  destinationType: "WALLET",
  walletId: "wallet-1",
  beneficiaryId: null,
  allocationMethod: "FIXED_AMOUNT",
  allocationValue: "30000",
  priority: 1,
  status: "ACTIVE",
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
};

const databaseRule = {
  ...rule,
  allocationValue: { toString: () => rule.allocationValue },
};

test("scopes rule reads and deletion to the authenticated user", async () => {
  const readWhere: Record<string, unknown>[] = [];
  const deleteWhere: Record<string, unknown>[] = [];
  const allocationQueries: Array<{
    by: string[];
    where: Record<string, unknown>;
  }> = [];
  const transactionClient = {
    splitRule: {
      async findMany(args: {
        where: Record<string, unknown>;
        orderBy: unknown;
      }) {
        readWhere.push(args.where);
        return [databaseRule];
      },
    },
    splitAllocation: {
      async groupBy(args: {
        by: string[];
        where: Record<string, unknown>;
      }) {
        allocationQueries.push(args);
        return [{ splitRuleId: rule.id, _sum: { actualAmount: 125_000n } }];
      },
    },
  };
  const prisma = {
    splitRule: {
      async findFirst(args: { where: Record<string, unknown> }) {
        readWhere.push(args.where);
        return databaseRule;
      },
      async deleteMany(args: { where: Record<string, unknown> }) {
        deleteWhere.push(args.where);
        return { count: 1 };
      },
    },
    async $transaction<T>(
      operation: (transaction: typeof transactionClient) => Promise<T>,
    ) {
      return operation(transactionClient);
    },
  } as unknown as PrismaClient;
  const repository = new PrismaSplitRuleRepository(prisma);

  assert.deepEqual(await repository.findAllByUserId("owner-1"), [
    { ...rule, allocatedThisMonth: "1250.00" },
  ]);
  assert.deepEqual(readWhere[0], { userId: "owner-1" });
  assert.deepEqual(allocationQueries[0].by, ["splitRuleId"]);
  const { ledgerTransaction, ...allocationWhere } =
    allocationQueries[0].where;
  assert.deepEqual(allocationWhere, {
    splitRuleId: { not: null },
    status: "SUCCEEDED",
    actualAmount: { not: null },
    execution: { is: { userId: "owner-1" } },
  });
  const transactionFilter = ledgerTransaction as {
    is: { postedAt: { gte: Date; lte: Date }; status: string };
  };
  assert.equal(transactionFilter.is.status, "POSTED");
  assert.equal(transactionFilter.is.postedAt.gte.getUTCDate(), 1);
  assert.equal(transactionFilter.is.postedAt.gte.getUTCHours(), 0);
  assert.ok(transactionFilter.is.postedAt.lte >= transactionFilter.is.postedAt.gte);
  assert.deepEqual(await repository.findById("owner-1", rule.id), rule);
  assert.deepEqual(readWhere[1], { id: rule.id, userId: "owner-1" });
  assert.equal(await repository.deleteById("owner-1", rule.id), true);
  assert.deepEqual(deleteWhere[0], { id: rule.id, userId: "owner-1" });
});

test("retrieves a rule only through the user's active destination", async () => {
  const destinationWhere: Record<string, unknown>[] = [];
  const ruleWhere: Record<string, unknown>[] = [];
  const prisma = {
    wallet: {
      async findFirst(args: { where: Record<string, unknown> }) {
        destinationWhere.push(args.where);
        return { id: "wallet-1" };
      },
    },
    splitRule: {
      async findFirst(args: { where: Record<string, unknown> }) {
        ruleWhere.push(args.where);
        return databaseRule;
      },
    },
  } as unknown as PrismaClient;
  const repository = new PrismaSplitRuleRepository(prisma);

  assert.deepEqual(
    await repository.findByDestination("owner-1", "WALLET", "wallet-1"),
    rule,
  );
  assert.deepEqual(destinationWhere[0], {
    id: "wallet-1",
    userId: "owner-1",
    deletedAt: null,
  });
  assert.deepEqual(ruleWhere[0], {
    userId: "owner-1",
    walletId: "wallet-1",
  });
});

test("rejects updates that would reuse another rule’s destination", async () => {
  const updateWhere: Record<string, unknown>[] = [];
  const findUniqueWhere: Record<string, unknown>[] = [];
  const transactionClient = {
    wallet: {
      async findFirst(args: { where: Record<string, unknown> }) {
        assert.deepEqual(args.where, {
          id: "wallet-2",
          userId: "owner-1",
          deletedAt: null,
        });
        return { id: "wallet-2" };
      },
    },
    splitRule: {
      async findFirst() {
        return { id: rule.id, destinationType: "WALLET" };
      },
      async findUnique(args: { where: Record<string, unknown> }) {
        findUniqueWhere.push(args.where);
        return { id: "rule-2" };
      },
      async updateMany(args: { where: Record<string, unknown> }) {
        updateWhere.push(args.where);
        return { count: 1 };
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
  const repository = new PrismaSplitRuleRepository(prisma);

  assert.deepEqual(
    await repository.updateById("owner-1", rule.id, {
      destinationType: "WALLET",
      walletId: "wallet-2",
    }),
    { kind: "DESTINATION_CONFLICT" },
  );
  assert.deepEqual(findUniqueWhere, [{ walletId: "wallet-2" }]);
  assert.deepEqual(updateWhere, []);
});
