import assert from "node:assert/strict";
import { test } from "node:test";
import { HttpError } from "../../../core/http/error-handler.js";
import type {
  CreateSplitRule,
  CreateSplitRuleResult,
  SplitRule,
  SplitRuleRepository,
} from "../domain/interfaces.js";
import { SplitRuleService } from "./services.js";

const rule: SplitRule = {
  id: "rule-1",
  userId: "user-1",
  name: "Rent and housing",
  destinationType: "WALLET",
  walletId: "wallet-1",
  beneficiaryId: null,
  allocationMethod: "FIXED_AMOUNT",
  allocationValue: "30000",
  priority: 1,
  status: "DRAFT",
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
};

const input: CreateSplitRule = {
  name: rule.name,
  destinationType: "WALLET",
  walletId: "wallet-1",
  allocationMethod: "FIXED_AMOUNT",
  allocationValue: "30000",
  priority: 1,
};

const createService = (
  result: CreateSplitRuleResult,
): SplitRuleService => {
  const repository: SplitRuleRepository = {
    async create() {
      return result;
    },
    async findAllByUserId() {
      return [rule];
    },
  };
  return new SplitRuleService(repository);
};

test("creates setup rules as drafts", async () => {
  const service = createService({ kind: "CREATED", rule });
  assert.equal((await service.create("user-1", input)).status, "DRAFT");
});

test("rejects a destination the user does not own", async () => {
  const service = createService({ kind: "DESTINATION_NOT_FOUND" });
  await assert.rejects(
    service.create("user-1", input),
    (error: unknown) => error instanceof HttpError && error.status === 404,
  );
});

test("rejects a second rule for the same destination", async () => {
  const service = createService({ kind: "DESTINATION_CONFLICT" });
  await assert.rejects(
    service.create("user-1", input),
    (error: unknown) => error instanceof HttpError && error.status === 409,
  );
});

test("lists the user’s split rules", async () => {
  const service = createService({ kind: "CREATED", rule });
  assert.deepEqual(await service.list("user-1"), [rule]);
});
