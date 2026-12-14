import assert from "node:assert/strict";
import { test } from "node:test";
import type { PrismaClient } from "../../../generated/prisma/client.js";
import { PrismaSalaryAccountRepository } from "./prisma_salary_account_repository.js";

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
