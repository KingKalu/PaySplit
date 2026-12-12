import assert from "node:assert/strict";
import { test } from "node:test";
import { HttpError } from "../../../core/http/error-handler.js";
import type {
  Transaction,
  TransactionFilters,
  TransactionRepository,
} from "../domain/interfaces.js";
import { TransactionService } from "./services.js";

const transaction: Transaction = {
  id: "transaction-1",
  reference: "txn_00000000000000000000000000000000",
  type: "WALLET_ALLOCATION",
  status: "POSTED",
  description: "Monthly savings",
  currency: "NGN",
  amount: "1250.00",
  sources: [],
  destinations: [],
  createdAt: new Date("2026-12-12T00:00:00.000Z"),
  postedAt: new Date("2026-12-12T00:00:00.000Z"),
};

const filters: TransactionFilters = {
  type: "WALLET_ALLOCATION",
  status: "POSTED",
  destinationId: "wallet-1",
  startDate: "2026-12-01",
  endDate: "2026-12-31",
  search: "savings",
  page: 1,
  limit: 50,
};

const createRepository = (
  overrides: Partial<TransactionRepository> = {},
): TransactionRepository => ({
  async findById() {
    return transaction;
  },
  async findHistory() {
    return {
      transactions: [transaction],
      page: 1,
      limit: 50,
      total: 1,
      totalPages: 1,
    };
  },
  ...overrides,
});

test("lists transactions using the authenticated user's filters", async () => {
  let receivedUserId = "";
  let receivedFilters: TransactionFilters | undefined;
  const service = new TransactionService(
    createRepository({
      async findHistory(userId, query) {
        receivedUserId = userId;
        receivedFilters = query;
        return {
          transactions: [transaction],
          page: query.page,
          limit: query.limit,
          total: 1,
          totalPages: 1,
        };
      },
    }),
  );

  const result = await service.list("user-1", filters);

  assert.equal(receivedUserId, "user-1");
  assert.deepEqual(receivedFilters, filters);
  assert.deepEqual(result.transactions, [transaction]);
});

test("returns 404 when a transaction is not owned by the authenticated user", async () => {
  const service = new TransactionService(
    createRepository({
      async findById() {
        return null;
      },
    }),
  );

  await assert.rejects(
    service.get("another-user", transaction.id),
    (error: unknown) => error instanceof HttpError && error.status === 404,
  );
});
