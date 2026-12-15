import assert from "node:assert/strict";
import { test } from "node:test";
import type { PrismaClient } from "../../../generated/prisma/client.js";
import { PrismaAdminRepository } from "./prisma_admin_repository.js";

test("paginates the full customer activity list and applies destination search", async () => {
  const countQueries: Array<{ where: Record<string, unknown> }> = [];
  const listQueries: Array<Record<string, unknown>> = [];
  const prisma = {
    ledgerTransaction: {
      async count(args: { where: Record<string, unknown> }) {
        countQueries.push(args);
        return 2_045;
      },
      async findMany(args: Record<string, unknown>) {
        listQueries.push(args);
        return [];
      },
    },
  } as unknown as PrismaClient;
  const repository = new PrismaAdminRepository(prisma);

  const result = await repository.listUserTransactions("customer-1", {
    search: "family",
    destinationType: "BENEFICIARY",
    page: 2,
    limit: 10,
  });

  assert.deepEqual(result, {
    transactions: [],
    page: 2,
    limit: 10,
    total: 2_045,
    totalPages: 205,
  });
  assert.equal(listQueries[0].skip, 10);
  assert.equal(listQueries[0].take, 10);
  assert.deepEqual(countQueries[0].where, listQueries[0].where);

  const where = countQueries[0].where;
  assert.equal(where.userId, "customer-1");
  assert.deepEqual(where.user, { is: { role: "CUSTOMER" } });
  assert.deepEqual(where.beneficiary, { isNot: null });
  assert.match(JSON.stringify(where.OR), /family/i);
});
