import type { TransactionHistoryOptions } from "../api/transactions-api";

export const transactionQueryKeys = {
  all: ["transactions"] as const,
  history: ["transactions", "history"] as const,
  historyWithFilters: (filters: TransactionHistoryOptions) =>
    ["transactions", "history", filters] as const,
};
