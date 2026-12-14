import type {
  SplitAllocationStatus,
  SplitExecutionStatus,
} from "../../../generated/prisma/client.js";

export type AllocationRule = {
  id: string;
  name: string;
  destinationType: "WALLET" | "BENEFICIARY";
  walletId: string | null;
  beneficiaryId: string | null;
  allocationMethod: "FIXED_AMOUNT" | "PERCENTAGE";
  allocationValue: string;
  priority: number;
  createdAt: Date;
  destination: {
    id: string;
    name: string;
    currency: string;
    bankCode?: string | null;
    bankName?: string;
    accountNumber?: string;
    accountName?: string;
    paymentNarration?: string | null;
    ledgerAccountId?: string;
  };
};

export type PlannedAllocation = {
  rule: AllocationRule;
  requestedAmount: bigint;
  availableAmount: bigint;
  status: "PENDING" | "SKIPPED";
  skipReason: string | null;
};

const parseDecimal = (value: string, scale: number): bigint => {
  const [whole, fraction = ""] = value.split(".");
  if (!/^\d+$/.test(whole) || !/^\d*$/.test(fraction)) {
    throw new Error("Split rule allocation value is invalid");
  }
  if (fraction.length > scale) {
    throw new Error("Split rule allocation value has unsupported precision");
  }
  return (
    BigInt(whole) * 10n ** BigInt(scale) +
    BigInt(fraction.padEnd(scale, "0") || "0")
  );
};

const getRequestedAmount = (
  allocationMethod: "FIXED_AMOUNT" | "PERCENTAGE",
  allocationValue: string,
  allocationBase: bigint,
): bigint => {
  if (allocationMethod === "FIXED_AMOUNT") {
    return parseDecimal(allocationValue, 2);
  }

  const percentageHundredths = parseDecimal(allocationValue, 2);
  if (percentageHundredths > 10_000n) {
    throw new Error("Split rule percentage cannot exceed 100");
  }

  return (allocationBase * percentageHundredths) / 10_000n;
};

export const calculateAllocationPlan = (
  rules: AllocationRule[],
  allocationBase: bigint,
  availableFunds: bigint,
  currency: string,
): PlannedAllocation[] => {
  if (allocationBase < 0n || availableFunds < 0n) {
    throw new Error("Split execution funds cannot be negative");
  }

  let remaining = availableFunds;
  const sortedRules = [...rules].sort(
    (left, right) =>
      left.priority - right.priority ||
      left.createdAt.getTime() - right.createdAt.getTime() ||
      left.id.localeCompare(right.id),
  );

  return sortedRules.map((rule) => {
    const requestedAmount = getRequestedAmount(
      rule.allocationMethod,
      rule.allocationValue,
      allocationBase,
    );
    if (rule.destination.currency !== currency) {
      return {
        rule,
        requestedAmount,
        availableAmount: remaining,
        status: "SKIPPED",
        skipReason: "Destination currency does not match the salary account",
      };
    }
    if (requestedAmount === 0n) {
      return {
        rule,
        requestedAmount,
        availableAmount: remaining,
        status: "SKIPPED",
        skipReason: "Allocation rounds below one minor currency unit",
      };
    }
    if (requestedAmount > remaining) {
      return {
        rule,
        requestedAmount,
        availableAmount: remaining,
        status: "SKIPPED",
        skipReason: "Insufficient funds",
      };
    }

    const availableAmount = remaining;
    remaining -= requestedAmount;
    return {
      rule,
      requestedAmount,
      availableAmount,
      status: "PENDING",
      skipReason: null,
    };
  });
};

export type AllocationSummaryItem = {
  destinationType: "WALLET" | "BENEFICIARY";
  status: SplitAllocationStatus;
  requestedAmount: bigint;
  actualAmount: bigint | null;
};

export type SplitExecutionSummary = {
  status: SplitExecutionStatus;
  walletAllocated: bigint;
  beneficiaryTransferred: bigint;
  pendingAmount: bigint;
  failedAmount: bigint;
  skippedAmount: bigint;
  remainingAmount: bigint;
};

export const summarizeExecution = (
  sourceAmount: bigint,
  availableAmount: bigint,
  allocations: AllocationSummaryItem[],
): SplitExecutionSummary => {
  if (sourceAmount < 0n || availableAmount < 0n) {
    throw new Error("Split execution funds cannot be negative");
  }

  let walletAllocated = 0n;
  let beneficiaryTransferred = 0n;
  let pendingAmount = 0n;
  let failedAmount = 0n;
  let skippedAmount = 0n;
  let succeededCount = 0;
  let failedCount = 0;
  let skippedCount = 0;
  let pendingCount = 0;

  for (const allocation of allocations) {
    switch (allocation.status) {
      case "SUCCEEDED":
        succeededCount += 1;
        if (allocation.destinationType === "WALLET") {
          walletAllocated += allocation.actualAmount ?? 0n;
        } else {
          beneficiaryTransferred += allocation.actualAmount ?? 0n;
        }
        break;
      case "PENDING":
        pendingCount += 1;
        pendingAmount += allocation.requestedAmount;
        break;
      case "FAILED":
      case "REVERSED":
        failedCount += 1;
        failedAmount += allocation.requestedAmount;
        break;
      case "SKIPPED":
        skippedCount += 1;
        skippedAmount += allocation.requestedAmount;
        break;
    }
  }

  let status: SplitExecutionStatus;
  if (pendingCount > 0) {
    status = "PENDING";
  } else if (succeededCount > 0 && failedCount + skippedCount > 0) {
    status = "PARTIALLY_COMPLETED";
  } else if (failedCount > 0 && succeededCount === 0) {
    status = "FAILED";
  } else {
    status = "SUCCEEDED";
  }

  const committedAmount =
    walletAllocated + beneficiaryTransferred + pendingAmount;
  return {
    status,
    walletAllocated,
    beneficiaryTransferred,
    pendingAmount,
    failedAmount,
    skippedAmount,
    remainingAmount:
      availableAmount > committedAmount
        ? availableAmount - committedAmount
        : 0n,
  };
};
