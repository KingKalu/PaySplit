import { useQuery } from "@tanstack/react-query";
import { getTransactions } from "../api/transactions-api";
import type { TransactionHistoryOptions } from "../api/transactions-api";
import { transactionQueryKeys } from "./transaction-query-keys";

export const useTransactionsQuery = (
  enabled = true,
  filters: TransactionHistoryOptions = {},
) =>
  useQuery({
    queryKey: transactionQueryKeys.historyWithFilters(filters),
    queryFn: () => getTransactions(filters),
    enabled,
    retry: false,
  });
