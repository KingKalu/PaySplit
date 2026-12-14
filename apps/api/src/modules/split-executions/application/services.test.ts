import assert from "node:assert/strict";
import { test } from "node:test";
import type {
  SplitExecutionRecord,
  SplitExecutionRepository,
} from "../domain/interfaces.js";
import { SplitExecutionService } from "./services.js";

const allocation = (id: string, destinationType: "WALLET" | "BENEFICIARY") => ({
  id,
  destinationType,
  destinationName: id,
  bankCode: destinationType === "BENEFICIARY" ? "044" : null,
  bankName: destinationType === "BENEFICIARY" ? "Test Bank" : null,
  accountNumber: destinationType === "BENEFICIARY" ? "1234567890" : null,
  accountName: destinationType === "BENEFICIARY" ? "Test Recipient" : null,
  paymentNarration: null,
  providerTransferReference: destinationType === "BENEFICIARY" ? "transfer-reference" : null,
  providerTransferId: null,
  providerMode: null,
  ruleName: id,
  allocationMethod: "FIXED_AMOUNT" as const,
  allocationValue: "10",
  priority: 1,
  requestedAmount: "10.00",
  actualAmount: null,
  providerFee: "0.00",
  status: "PENDING" as const,
  skipReason: null,
  failureReason: null,
  createdAt: new Date("2026-01-01T00:00:00Z"),
  completedAt: null,
});

const execution: SplitExecutionRecord = {
  id: "execution-1",
  reference: "execution-reference",
  trigger: "AUTOMATIC",
  currency: "NGN",
  sourceAmount: "20.00",
  availableAmount: "20.00",
  remainingAmount: "0.00",
  walletAllocated: "0.00",
  beneficiaryTransferred: "0.00",
  pendingAmount: "20.00",
  failedAmount: "0.00",
  skippedAmount: "0.00",
  failureReason: null,
  status: "PROCESSING",
  createdAt: new Date("2026-01-01T00:00:00Z"),
  completedAt: null,
  allocations: [
    allocation("wallet-allocation", "WALLET"),
    allocation("beneficiary-allocation", "BENEFICIARY"),
  ],
};

const createRepository = (
  overrides: Partial<SplitExecutionRepository> = {},
): SplitExecutionRepository => ({
  async initializeAutomatic() {
    return execution;
  },
  async initializeAutomaticForProviderTransaction() {
    return execution;
  },
  async initializeManual() {
    return execution;
  },
  async findHistory() {
    return { executions: [], page: 1, limit: 50, total: 0, totalPages: 0 };
  },
  async findById() {
    return execution;
  },
  async claimExecutions() {
    return ["execution-1"];
  },
  async getForProcessing() {
    return execution;
  },
  async markWalletAllocationSucceeded() {},
  async markBeneficiaryTransferStarted() {},
  async markBeneficiaryTransferSucceeded() {},
  async markBeneficiaryTransferFailed() {},
  async markBeneficiaryTransferReversed() {},
  async skipBeneficiaryAllocation() {},
  async refreshSummary() {},
  ...overrides,
});

test("processes Wallet allocations and reports an unavailable Beneficiary provider", async () => {
  const processedWallets: string[] = [];
  const skippedBeneficiaries: Array<{ id: string; reason: string }> = [];
  let summaryRefreshed = false;
  const service = new SplitExecutionService(
    createRepository({
      async markWalletAllocationSucceeded(allocationId) {
        processedWallets.push(allocationId);
      },
      async skipBeneficiaryAllocation(allocationId, reason) {
        skippedBeneficiaries.push({ id: allocationId, reason });
      },
      async refreshSummary() {
        summaryRefreshed = true;
      },
    }),
  );

  await service.processPending();

  assert.deepEqual(processedWallets, ["wallet-allocation"]);
  assert.deepEqual(skippedBeneficiaries, [
    {
      id: "beneficiary-allocation",
      reason: "Beneficiary transfer provider is unavailable",
    },
  ]);
  assert.equal(summaryRefreshed, true);
});
