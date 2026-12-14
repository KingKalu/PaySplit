import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import type { Request, Response } from "express";
import { test } from "node:test";
import { createHePaidWebhookController } from "../../salary-accounts/api/webhook-controller.js";
import type { PaymentProvider } from "../../../shared/domain/payment-provider.js";
import type {
  SplitExecutionAllocation,
  SplitExecutionRecord,
  SplitExecutionRepository,
} from "../domain/interfaces.js";
import { SplitExecutionService } from "../application/services.js";

const secret = "salary-split-integration-secret";
const timestamp = Math.floor(Date.now() / 1000);
const eventBody = Buffer.from(
  JSON.stringify({
    id: "event-salary-1",
    type: "virtual_account.credited",
    createdAt: "2026-01-01T10:00:00.000Z",
    mode: "Live",
    data: {
      transaction: {
        id: "provider-salary-1",
        reference: "salary-reference-1",
        status: "Succeeded",
        amount: 12500,
        amountPaid: 12500,
        fee: 0,
        currency: "NGN",
        paidAt: "2026-01-01T10:00:00.000Z",
      },
      virtualAccount: {
        id: "virtual-account-1",
        reference: "salary-account-1",
        status: "Active",
      },
    },
  }),
);
const signature = `t=${timestamp},v1=${createHmac("sha256", secret)
  .update(`${timestamp}.`)
  .update(eventBody)
  .digest("hex")}`;

const allocation: SplitExecutionAllocation = {
  id: "allocation-1",
  destinationType: "BENEFICIARY" as const,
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
  allocationMethod: "FIXED_AMOUNT" as const,
  allocationValue: "125",
  priority: 1,
  requestedAmount: "125.00",
  actualAmount: null,
  providerFee: "0.00",
  status: "PENDING" as const,
  skipReason: null,
  failureReason: null,
  createdAt: new Date("2026-01-01T10:00:00.000Z"),
  completedAt: null,
};

const execution: SplitExecutionRecord = {
  id: "execution-1",
  reference: "execution-reference-1",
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
  status: "QUEUED",
  createdAt: new Date("2026-01-01T10:00:00.000Z"),
  completedAt: null,
  allocations: [allocation],
};

test("confirmed salary webhook executes a Beneficiary allocation end to end", async () => {
  let confirmed = false;
  let queued = false;
  const steps: string[] = [];
  const repository: SplitExecutionRepository = {
    async initializeAutomatic() {
      return execution;
    },
    async initializeAutomaticForProviderTransaction(providerTransactionId) {
      assert.equal(providerTransactionId, "provider-salary-1");
      assert.equal(confirmed, true);
      queued = true;
      steps.push("execution-queued");
      return execution;
    },
    async initializeManual() {
      return execution;
    },
    async findHistory() {
      return { executions: [], page: 1, limit: 10, total: 0, totalPages: 0 };
    },
    async findById() {
      return execution;
    },
    async claimExecutions() {
      return queued ? [execution.id] : [];
    },
    async getForProcessing() {
      return execution;
    },
    async markWalletAllocationSucceeded() {},
    async markBeneficiaryTransferStarted(_id, _providerId, _reference, mode) {
      allocation.providerMode = mode;
      steps.push("transfer-started");
    },
    async markBeneficiaryTransferSucceeded(_id, fee) {
      assert.equal(fee, 100n);
      allocation.status = "SUCCEEDED";
      allocation.actualAmount = allocation.requestedAmount;
      steps.push("allocation-posted");
    },
    async markBeneficiaryTransferFailed(_id, reason) {
      throw new Error(`Unexpected failed transfer: ${reason}`);
    },
    async markBeneficiaryTransferReversed(_id, reason) {
      throw new Error(`Unexpected reversed transfer: ${reason}`);
    },
    async skipBeneficiaryAllocation(_id, reason) {
      throw new Error(`Unexpected skipped transfer: ${reason}`);
    },
    async refreshSummary() {
      steps.push("execution-refreshed");
    },
  };
  const provider: PaymentProvider = {
    name: "test-provider",
    async provisionVirtualAccount() {
      throw new Error("Not used");
    },
    async createPayment() {
      throw new Error("Not used");
    },
    async verifyPayment() {
      throw new Error("Not used");
    },
    async listSupportedBanks() {
      return [];
    },
    async resolveBankAccount(input) {
      return { ...input, accountName: "Test Recipient", bankName: "Test Bank" };
    },
    async createBankTransfer(input) {
      assert.equal(input.amount, 12500);
      assert.equal(input.recipient.accountNumber, "0123456789");
      steps.push("provider-transfer-succeeded");
      return {
        id: "provider-transfer-1",
        reference: input.reference,
        mode: "Test",
        status: "SUCCEEDED",
        amount: input.amount,
        currency: input.currency,
        fee: 100,
        failureReason: null,
        completedAt: new Date("2026-01-01T10:01:00.000Z"),
      };
    },
    async getBankTransfer() {
      throw new Error("Not used");
    },
  };
  const splitService = new SplitExecutionService(repository, provider);
  const controller = createHePaidWebhookController(
    {
      async confirmIncomingPayment(event) {
        assert.equal(event.amountPaid, 12500n);
        confirmed = true;
        steps.push("salary-confirmed");
        return true;
      },
    },
    secret,
    splitService,
  );
  const request = {
    body: eventBody,
    get(name: string) {
      return {
        "HePaid-Signature": signature,
        "HePaid-Event-Id": "event-salary-1",
        "HePaid-Event-Type": "virtual_account.credited",
      }[name];
    },
  } as unknown as Request;
  let statusCode = 0;
  let responseBody: unknown;
  const response = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(body: unknown) {
      responseBody = body;
      return this;
    },
  } as unknown as Response;

  await controller(request, response, () => {});
  await splitService.processPending();

  assert.equal(statusCode, 200);
  assert.deepEqual(responseBody, { received: true, duplicate: false });
  assert.deepEqual(steps, [
    "salary-confirmed",
    "execution-queued",
    "provider-transfer-succeeded",
    "transfer-started",
    "allocation-posted",
    "execution-refreshed",
  ]);
  assert.equal(allocation.status, "SUCCEEDED");
});
