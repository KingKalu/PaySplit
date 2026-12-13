import { useQuery } from "@tanstack/react-query";
import { getTransactions } from "../api/transactions-api";
import { transactionQueryKeys } from "./transaction-query-keys";

export const useTransactionsQuery = (enabled = true) =>
  useQuery({
    queryKey: transactionQueryKeys.history,
    queryFn: getTransactions,
    enabled,
    retry: false,
  });
