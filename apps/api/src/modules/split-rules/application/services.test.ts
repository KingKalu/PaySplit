import assert from "node:assert/strict";
import { test } from "node:test";
import { HttpError } from "../../../core/http/error-handler.js";
import type {
  ChangeSplitRuleStatusResult,
  CreateSplitRule,
  CreateSplitRuleResult,
  SplitRule,
  SplitRuleRepository,
  UpdateSplitRuleResult,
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
  overrides: {
    findById?: SplitRuleRepository["findById"];
    findByDestination?: SplitRuleRepository["findByDestination"];
    updateById?: SplitRuleRepository["updateById"];
    changeStatus?: SplitRuleRepository["changeStatus"];
    deleteById?: SplitRuleRepository["deleteById"];
  } = {},
): SplitRuleService => {
  const repository: SplitRuleRepository = {
    async create() {
      return result;
    },
    async findAllByUserId() {
      return [{ ...rule, allocatedThisMonth: "0.00" }];
    },
    async findById() {
      return rule;
    },
    async findByDestination() {
      return rule;
    },
    async updateById(): Promise<UpdateSplitRuleResult> {
      return { kind: "UPDATED", rule };
    },
    async changeStatus(
      _userId,
      _ruleId,
      _expectedStatus,
      targetStatus,
    ): Promise<ChangeSplitRuleStatusResult> {
      return { kind: "UPDATED", rule: { ...rule, status: targetStatus } };
    },
    async deleteById() {
      return true;
    },
    ...overrides,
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
  assert.deepEqual(await service.list("user-1"), [
    { ...rule, allocatedThisMonth: "0.00" },
  ]);
});

test("retrieves a rule by ID and by destination", async () => {
  const service = createService({ kind: "CREATED", rule });
  assert.equal((await service.get("user-1", rule.id)).id, rule.id);
  assert.equal(
    (await service.getForDestination("user-1", "WALLET", "wallet-1")).id,
    rule.id,
  );
});

test("returns not found when a rule is outside the user’s scope", async () => {
  const service = createService(
    { kind: "CREATED", rule },
    {
      async findById() {
        return null;
      },
    },
  );

  await assert.rejects(
    service.get("user-2", rule.id),
    (error: unknown) => error instanceof HttpError && error.status === 404,
  );
});

test("updates a rule and rejects a conflicting destination", async () => {
  const service = createService({ kind: "CREATED", rule });
  assert.equal(
    (await service.update("user-1", rule.id, { priority: 2 })).id,
    rule.id,
  );

  const conflictingService = createService(
    { kind: "CREATED", rule },
    {
      async updateById() {
        return { kind: "DESTINATION_CONFLICT" };
      },
    },
  );
  await assert.rejects(
    conflictingService.update("user-1", rule.id, { priority: 2 }),
    (error: unknown) => error instanceof HttpError && error.status === 409,
  );
});

test("pauses and resumes rules while rejecting invalid status transitions", async () => {
  const service = createService({ kind: "CREATED", rule });
  assert.equal((await service.pause("user-1", rule.id)).status, "PAUSED");
  assert.equal((await service.resume("user-1", rule.id)).status, "ACTIVE");

  const draftService = createService(
    { kind: "CREATED", rule },
    {
      async changeStatus(): Promise<ChangeSplitRuleStatusResult> {
        return { kind: "STATUS_CONFLICT" };
      },
    },
  );
  await assert.rejects(
    draftService.pause("user-1", rule.id),
    (error: unknown) => error instanceof HttpError && error.status === 409,
  );
});

test("activates only draft rules", async () => {
  const transitions: Array<[string, string, string, string]> = [];
  const service = createService(
    { kind: "CREATED", rule },
    {
      async changeStatus(
        userId,
        ruleId,
        expectedStatus,
        targetStatus,
      ): Promise<ChangeSplitRuleStatusResult> {
        transitions.push([userId, ruleId, expectedStatus, targetStatus]);
        return { kind: "UPDATED", rule: { ...rule, status: targetStatus } };
      },
    },
  );

  assert.equal((await service.activate("user-1", rule.id)).status, "ACTIVE");
  assert.deepEqual(transitions, [
    ["user-1", rule.id, "DRAFT", "ACTIVE"],
  ]);

  const activeService = createService(
    { kind: "CREATED", rule },
    {
      async changeStatus(): Promise<ChangeSplitRuleStatusResult> {
        return { kind: "STATUS_CONFLICT" };
      },
    },
  );
  await assert.rejects(
    activeService.activate("user-1", rule.id),
    (error: unknown) =>
      error instanceof HttpError &&
      error.status === 409 &&
      error.message === "Only draft split rules can be activated",
  );
});

test("deletes only an existing user-owned rule", async () => {
  const service = createService({ kind: "CREATED", rule });
  await service.delete("user-1", rule.id);

  const missingService = createService(
    { kind: "CREATED", rule },
    {
      async deleteById() {
        return false;
      },
    },
  );
  await assert.rejects(
    missingService.delete("user-2", rule.id),
    (error: unknown) => error instanceof HttpError && error.status === 404,
  );
});
