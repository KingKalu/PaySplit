import { apiClient } from "../../../lib/api/client";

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
  providerMode: "Test" | "Live" | null;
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
  createdAt: string;
  completedAt: string | null;
};

export type SplitExecution = {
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
  createdAt: string;
  completedAt: string | null;
  allocations: SplitExecutionAllocation[];
};

export type SplitExecutionHistory = {
  executions: SplitExecution[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export const getSplitExecutions = async (
  page = 1,
  limit = 50,
): Promise<SplitExecutionHistory> => {
  const { data } = await apiClient.get<SplitExecutionHistory>(
    "/split-executions",
    { params: { page, limit } },
  );
  return data;
};

export const getSplitExecution = async (
  executionId: string,
): Promise<SplitExecution> => {
  const { data } = await apiClient.get<{ execution: SplitExecution }>(
    `/split-executions/${executionId}`,
  );
  return data.execution;
};

export const runSplitNow = async (
  idempotencyKey: string,
): Promise<SplitExecution> => {
  const { data } = await apiClient.post<{ execution: SplitExecution }>(
    "/split-executions/run-now",
    { idempotencyKey },
  );
  return data.execution;
};
