import { HttpError } from "../../../core/http/error-handler.js";
import type { PaymentProvider } from "../../../shared/domain/payment-provider.js";
import { PaymentProviderError } from "../../../shared/domain/payment-provider.js";
import type {
  SplitExecutionHistory,
  SplitExecutionAllocation,
  SplitExecutionRecord,
  SplitExecutionRepository,
} from "../domain/interfaces.js";

export class SplitExecutionService {
  private processing = false;

  constructor(
    private readonly repository: SplitExecutionRepository,
    private readonly paymentProvider?: PaymentProvider,
    private readonly notificationService?: {
      notifyTransfer(allocationId: string, succeeded: boolean): Promise<void>;
    },
  ) {}

  ensureAutomaticForSalaryPayment(
    salaryPaymentId: string,
  ): Promise<SplitExecutionRecord> {
    return this.repository.initializeAutomatic(salaryPaymentId);
  }

  ensureAutomaticForProviderTransaction(
    providerTransactionId: string,
  ): Promise<void> {
    return this.repository
      .initializeAutomaticForProviderTransaction(providerTransactionId)
      .then(() => undefined);
  }

  runNow(
    userId: string,
    idempotencyKey: string,
  ): Promise<SplitExecutionRecord> {
    return this.repository.initializeManual(userId, idempotencyKey);
  }

  list(
    userId: string,
    page: number,
    limit: number,
  ): Promise<SplitExecutionHistory> {
    return this.repository.findHistory(userId, page, limit);
  }

  async get(
    userId: string,
    executionId: string,
  ): Promise<SplitExecutionRecord> {
    const execution = await this.repository.findById(userId, executionId);
    if (!execution) {
      throw new HttpError(404, "Split execution not found");
    }
    return execution;
  }

  async processPending(): Promise<void> {
    if (this.processing) {
      return;
    }
    this.processing = true;
    try {
      const executionIds = await this.repository.claimExecutions(10);
      for (const executionId of executionIds) {
        await this.processExecution(executionId);
      }
    } finally {
      this.processing = false;
    }
  }

  private async processExecution(executionId: string): Promise<void> {
    const execution = await this.repository.getForProcessing(executionId);
    if (!execution) {
      return;
    }
    try {
      for (const allocation of execution.allocations) {
        if (allocation.status !== "PENDING") {
          continue;
        }
        if (allocation.destinationType === "WALLET") {
          await this.repository.markWalletAllocationSucceeded(allocation.id);
          continue;
        }
        await this.processBeneficiaryAllocation(execution, allocation);
      }
      await this.repository.refreshSummary(executionId);
    } catch (error) {
      console.error(`Split execution ${executionId} processing failed`, error);
      throw error;
    }
  }

  private async processBeneficiaryAllocation(
    execution: SplitExecutionRecord,
    allocation: SplitExecutionAllocation,
  ): Promise<void> {
    if (!this.paymentProvider) {
      await this.repository.skipBeneficiaryAllocation(
        allocation.id,
        "Beneficiary transfer provider is unavailable",
      );
      await this.notificationService?.notifyTransfer(allocation.id, false);
      return;
    }

    if (
      !allocation.bankCode ||
      !allocation.bankName ||
      !allocation.accountNumber ||
      !allocation.accountName
    ) {
      await this.repository.markBeneficiaryTransferFailed(
        allocation.id,
        "Beneficiary bank details are unavailable",
      );
      await this.notificationService?.notifyTransfer(allocation.id, false);
      return;
    }

    try {
      if (!allocation.providerTransferReference) {
        await this.repository.markBeneficiaryTransferFailed(
          allocation.id,
          "Beneficiary transfer reference is unavailable",
        );
        await this.notificationService?.notifyTransfer(allocation.id, false);
        return;
      }

      let result;
      if (allocation.providerTransferId) {
        result = await this.paymentProvider.getBankTransfer(
          allocation.providerTransferReference,
        );
      } else {
        result = await this.paymentProvider.createBankTransfer({
          reference: allocation.providerTransferReference,
          idempotencyKey: allocation.providerTransferReference,
          amount: Number.parseInt(
            this.toMinorUnits(allocation.requestedAmount).toString(),
            10,
          ),
          currency: execution.currency,
          recipient: {
            bankCode: allocation.bankCode,
            bankName: allocation.bankName,
            accountNumber: allocation.accountNumber,
            accountName: allocation.accountName,
          },
          narration: allocation.paymentNarration ?? allocation.destinationName,
        });
        await this.repository.markBeneficiaryTransferStarted(
          allocation.id,
          result.id,
          result.reference,
          result.mode,
        );
      }

      switch (result.status) {
        case "SUCCEEDED":
          await this.repository.markBeneficiaryTransferSucceeded(
            allocation.id,
            BigInt(result.fee),
          );
          await this.notificationService?.notifyTransfer(allocation.id, true);
          return;
        case "FAILED":
          await this.repository.markBeneficiaryTransferFailed(
            allocation.id,
            result.failureReason ?? "Beneficiary transfer failed",
          );
          await this.notificationService?.notifyTransfer(allocation.id, false);
          return;
        case "REVERSED":
          await this.repository.markBeneficiaryTransferReversed(
            allocation.id,
            result.failureReason ?? "Beneficiary transfer was reversed",
          );
          await this.notificationService?.notifyTransfer(allocation.id, false);
          return;
        case "PENDING":
        case "PROCESSING":
          return;
      }
    } catch (error) {
      if (
        error instanceof PaymentProviderError &&
        (error.message.includes("request failed") ||
          /HTTP (408|429|5\d\d)/.test(error.message))
      ) {
        return;
      }
      const reason =
        error instanceof Error
          ? error.message
          : "Beneficiary transfer provider request failed";
      await this.repository.markBeneficiaryTransferFailed(allocation.id, reason);
      await this.notificationService?.notifyTransfer(allocation.id, false);
    }
  }

  private toMinorUnits(amount: string): bigint {
    const match = /^(\d+)\.(\d{1,2})$/.exec(amount);
    if (!match) {
      throw new Error("Split allocation amount is invalid");
    }
    return (
      BigInt(match[1]) * 100n +
      BigInt(match[2].padEnd(2, "0"))
    );
  }
}
