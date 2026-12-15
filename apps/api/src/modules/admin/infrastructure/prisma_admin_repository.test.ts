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

test("lists users with profile, active salary account, and confirmed live salary totals", async () => {
  const rawQueries: unknown[] = [];
  const userQueries: Array<Record<string, unknown>> = [];
  const paymentQueries: Array<Record<string, unknown>> = [];
  const prisma = {
    async $queryRaw(query: unknown) {
      rawQueries.push(query);
      return rawQueries.length === 1 ? [{ total: "1" }] : [{ id: "customer-1" }];
    },
    user: {
      async findMany(args: Record<string, unknown>) {
        userQueries.push(args);
        return [
          {
            id: "customer-1",
            name: "Sam Osie",
            email: "sam@example.com",
            phoneNumber: null,
            createdAt: new Date("2025-11-21T11:00:00.000Z"),
            country: "Nigeria",
            expectedSalaryDay: 28,
            monthlySalaryAmount: { toFixed: () => "250000.00" },
            salaryAccounts: [
              {
                bankName: "Providus Bank",
                accountNumber: "1234567890",
              },
            ],
            kycVerifications: [{ status: "VERIFIED", method: "BVN" }],
          },
        ];
      },
    },
    salaryPayment: {
      async groupBy(args: Record<string, unknown>) {
        paymentQueries.push(args);
        return [
          {
            userId: "customer-1",
            currency: "NGN",
            _sum: { amountPaid: 285_000_000n },
          },
        ];
      },
    },
  } as unknown as PrismaClient;
  const repository = new PrismaAdminRepository(prisma);

  const result = await repository.listUsers({
    search: "",
    verification: "all",
    page: 1,
    limit: 10,
  });

  assert.equal(result.users.length, 1);
  assert.deepEqual(result.users[0], {
    id: "customer-1",
    name: "Sam Osie",
    email: "sam@example.com",
    phoneNumber: null,
    verificationStatus: "VERIFIED",
    createdAt: new Date("2025-11-21T11:00:00.000Z"),
    salaryAccountCount: 1,
    country: "Nigeria",
    expectedSalaryDay: 28,
    verificationMethod: "BVN",
    monthlySalaryAmount: "250000.00",
    salaryAccount: {
      bankName: "Providus Bank",
      accountNumber: "****7890",
    },
    totalSalaryPaid: [{ currency: "NGN", amount: "2850000.00" }],
  });
  assert.equal(userQueries[0].select !== undefined, true);
  assert.deepEqual(paymentQueries[0].where, {
    userId: { in: ["customer-1"] },
    mode: "Live",
  });
});
