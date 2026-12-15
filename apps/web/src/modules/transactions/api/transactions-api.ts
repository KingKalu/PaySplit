import { apiClient } from "../../../lib/api/client";

export type Transaction = {
  id: string;
  reference: string;
  type:
    | "SALARY_RECEIPT"
    | "WALLET_ALLOCATION"
    | "WALLET_RETURN"
    | "BENEFICIARY_TRANSFER"
    | "FEE"
    | "REVERSAL"
    | "OTHER";
  status: "PENDING" | "POSTED" | "FAILED";
  description: string | null;
  currency: string;
  amount: string | null;
  sources: Array<{
    id: string;
    type: "WALLET" | "SALARY_ACCOUNT";
    name: string;
  }>;
  destinations: Array<{
    id: string;
    type: "WALLET" | "SALARY_ACCOUNT" | "BENEFICIARY";
    name: string;
  }>;
  createdAt: string;
  postedAt: string | null;
};

export type TransactionHistory = {
  transactions: Transaction[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export type TransactionHistoryOptions = {
  page?: number;
  limit?: number;
  destinationType?: "WALLET" | "BENEFICIARY";
  destinationId?: string;
  walletId?: string;
  direction?: "IN" | "OUT";
  type?: Transaction["type"];
  status?: Transaction["status"];
  startDate?: string;
  endDate?: string;
  search?: string;
};

export const getTransactions = async (
  options: TransactionHistoryOptions = {},
): Promise<TransactionHistory> => {
  const { data } = await apiClient.get<TransactionHistory>("/transactions", {
    params: { page: 1, limit: 100, ...options },
  });
  return data;
};

export const getTransactionStatementCsv = async (): Promise<Blob> => {
  const { data } = await apiClient.get<Blob>("/transactions/statement/csv", {
    responseType: "blob",
  });
  return data;
};
