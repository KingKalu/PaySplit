export type SplitExecutionAllocation = {
  id: string;
  destinationType: "WALLET" | "BENEFICIARY";
  destinationName: string;
  bankCode: string | null;
  bankName: string | null;
  accountNumber: string | null;
  accountName: string | null;
  paymentNarration: string | null;
  providerTransferReference: string | null;
  providerTransferId: string | null;
  providerMode: string | null;
  ruleName: string;
  allocationMethod: "FIXED_AMOUNT" | "PERCENTAGE";
  allocationValue: string;
  priority: number;
  requestedAmount: string;
  actualAmount: string | null;
  providerFee: string;
  status: "PENDING" | "SUCCEEDED" | "FAILED" | "SKIPPED" | "REVERSED";
  skipReason: string | null;
  failureReason: string | null;
  createdAt: Date;
  completedAt: Date | null;
};

export type SplitExecutionRecord = {
  id: string;
  reference: string;
  trigger: "AUTOMATIC" | "MANUAL";
  currency: string;
  sourceAmount: string;
  availableAmount: string;
  remainingAmount: string;
  walletAllocated: string;
  beneficiaryTransferred: string;
  pendingAmount: string;
  failedAmount: string;
  skippedAmount: string;
  failureReason: string | null;
  status:
    | "QUEUED"
    | "PROCESSING"
    | "PENDING"
    | "SUCCEEDED"
    | "PARTIALLY_COMPLETED"
    | "FAILED";
  createdAt: Date;
  completedAt: Date | null;
  allocations: SplitExecutionAllocation[];
};

export type SplitExecutionHistory = {
  executions: SplitExecutionRecord[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export interface SplitExecutionRepository {
  initializeAutomatic(salaryPaymentId: string): Promise<SplitExecutionRecord>;
  initializeAutomaticForProviderTransaction(
    providerTransactionId: string,
  ): Promise<SplitExecutionRecord>;
  initializeManual(
    userId: string,
    idempotencyKey: string,
  ): Promise<SplitExecutionRecord>;
  findHistory(
    userId: string,
    page: number,
    limit: number,
  ): Promise<SplitExecutionHistory>;
  findById(
    userId: string,
    executionId: string,
  ): Promise<SplitExecutionRecord | null>;
  claimExecutions(limit: number): Promise<string[]>;
  getForProcessing(executionId: string): Promise<SplitExecutionRecord | null>;
  markWalletAllocationSucceeded(allocationId: string): Promise<void>;
  markBeneficiaryTransferStarted(
    allocationId: string,
    providerTransferId: string,
    providerReference: string,
    providerMode: "Test" | "Live",
  ): Promise<void>;
  markBeneficiaryTransferSucceeded(
    allocationId: string,
    providerFee: bigint,
  ): Promise<void>;
  markBeneficiaryTransferFailed(
    allocationId: string,
    reason: string,
  ): Promise<void>;
  markBeneficiaryTransferReversed(
    allocationId: string,
    reason: string,
  ): Promise<void>;
  skipBeneficiaryAllocation(
    allocationId: string,
    reason: string,
  ): Promise<void>;
  refreshSummary(executionId: string): Promise<void>;
}
