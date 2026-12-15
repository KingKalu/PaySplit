import assert from "node:assert/strict";
import { test } from "node:test";
import {
  PaymentProviderError,
  type BankTransferResult,
  type PaymentProvider,
} from "../../../shared/domain/payment-provider.js";
import type {
  SplitExecutionAllocation,
  SplitExecutionRecord,
  SplitExecutionRepository,
} from "../domain/interfaces.js";
import { SplitExecutionService } from "./services.js";

const transferResult = (
  status: BankTransferResult["status"],
): BankTransferResult => ({
  id: "provider-transfer-1",
  reference: "provider-reference-1",
  mode: "Test",
  status,
  amount: 12500,
  currency: "NGN",
  fee: 100,
  failureReason: status === "FAILED" ? "Insufficient provider funds" : null,
  completedAt: status === "SUCCEEDED" ? new Date() : null,
});

const providerWith = (
  create: () => Promise<BankTransferResult>,
  get: () => Promise<BankTransferResult> = async () =>
    transferResult("PENDING"),
): PaymentProvider => ({
  name: "test-provider",
  async provisionVirtualAccount() {
    throw new Error("Not used by this test");
  },
  async createPayment() {
    throw new Error("Not used by this test");
  },
  async verifyPayment() {
    throw new Error("Not used by this test");
  },
  async listSupportedBanks() {
    return [];
  },
  async resolveBankAccount(input) {
    return { ...input, accountName: "Test Recipient", bankName: "Test Bank" };
  },
  createBankTransfer: create,
  getBankTransfer: get,
});

const beneficiaryAllocation: SplitExecutionAllocation = {
  id: "allocation-1",
  destinationType: "BENEFICIARY",
  destinationName: "Rent",
  bankCode: "044",
  bankName: "Test Bank",
  accountNumber: "0123456789",
  accountName: "Test Recipient",
  paymentNarration: "Monthly rent",
  providerTransferReference: "transfer-reference-1",
  providerTransferId: null,
  providerMode: null,
  ruleName: "Rent",
  allocationMethod: "FIXED_AMOUNT",
  allocationValue: "125",
  priority: 1,
  requestedAmount: "125.00",
  actualAmount: null,
  providerFee: "0.00",
  status: "PENDING",
  skipReason: null,
  failureReason: null,
  createdAt: new Date("2026-01-01T00:00:00Z"),
  completedAt: null,
};

const execution: SplitExecutionRecord = {
  id: "execution-1",
  reference: "execution-reference",
  trigger: "AUTOMATIC",
  currency: "NGN",
  sourceAmount: "125.00",
  availableAmount: "125.00",
  remainingAmount: "0.00",
  walletAllocated: "0.00",
  beneficiaryTransferred: "0.00",
  pendingAmount: "125.00",
  failedAmount: "0.00",
  skippedAmount: "0.00",
  failureReason: null,
  status: "PROCESSING",
  createdAt: new Date("2026-01-01T00:00:00Z"),
  completedAt: null,
  allocations: [beneficiaryAllocation],
};

const runTransfer = async (
  create: () => Promise<BankTransferResult>,
  get?: () => Promise<BankTransferResult>,
) => {
  const allocation = { ...beneficiaryAllocation };
  const record = { ...execution, allocations: [allocation] };
  const updates: Array<{ status: string; reason?: string }> = [];
  const repository: SplitExecutionRepository = {
    async initializeAutomatic() {
      return record;
    },
    async initializeAutomaticForProviderTransaction() {
      return record;
    },
    async initializeManual() {
      return record;
    },
    async findHistory() {
      return { executions: [], page: 1, limit: 10, total: 0, totalPages: 0 };
    },
    async findById() {
      return record;
    },
    async claimExecutions() {
      return [record.id];
    },
    async getForProcessing() {
      return { ...record, allocations: [{ ...allocation }] };
    },
    async markWalletAllocationSucceeded() {},
    async markBeneficiaryTransferStarted(_id, providerId, reference, mode) {
      allocation.providerTransferId = providerId;
      allocation.providerTransferReference = reference;
      allocation.providerMode = mode;
      updates.push({ status: "STARTED" });
    },
    async markBeneficiaryTransferSucceeded() {
      allocation.status = "SUCCEEDED";
      updates.push({ status: "SUCCEEDED" });
    },
    async markBeneficiaryTransferFailed(_id, reason) {
      allocation.status = "FAILED";
      updates.push({ status: "FAILED", reason });
    },
    async markBeneficiaryTransferReversed(_id, reason) {
      allocation.status = "REVERSED";
      updates.push({ status: "REVERSED", reason });
    },
    async skipBeneficiaryAllocation(_id, reason) {
      allocation.status = "SKIPPED";
      updates.push({ status: "SKIPPED", reason });
    },
    async refreshSummary() {},
  };
  const service = new SplitExecutionService(
    repository,
    providerWith(create, get),
  );
  await service.processPending();
  return { allocation, updates, service };
};

test("records successful and failed provider transfer outcomes", async () => {
  const success = await runTransfer(async () => transferResult("SUCCEEDED"));
  assert.deepEqual(
    success.updates.map(({ status }) => status),
    ["STARTED", "SUCCEEDED"],
  );

  const failure = await runTransfer(async () => transferResult("FAILED"));
  assert.deepEqual(
    failure.updates.map(({ status }) => status),
    ["STARTED", "FAILED"],
  );
  assert.match(failure.updates[1].reason ?? "", /Insufficient provider funds/);
});

test("keeps pending and uncertain provider outcomes unresolved", async () => {
  const pending = await runTransfer(async () => transferResult("PENDING"));
  assert.equal(pending.allocation.status, "PENDING");
  assert.deepEqual(
    pending.updates.map(({ status }) => status),
    ["STARTED"],
  );

  const uncertain = await runTransfer(async () => {
    throw new PaymentProviderError("HePaid request failed: timeout");
  });
  assert.equal(uncertain.allocation.status, "PENDING");
  assert.deepEqual(uncertain.updates, []);
});

test("reconciles an uncertain transfer before creating another provider transfer", async () => {
  let createCount = 0;
  let getCount = 0;
  const { updates, service } = await runTransfer(
    async () => {
      createCount += 1;
      return transferResult("PENDING");
    },
    async () => {
      getCount += 1;
      return transferResult("SUCCEEDED");
    },
  );

  await service.processPending();
  assert.equal(createCount, 1);
  assert.equal(getCount, 1);
  assert.equal(
    updates.filter(({ status }) => status === "SUCCEEDED").length,
    1,
  );
});
