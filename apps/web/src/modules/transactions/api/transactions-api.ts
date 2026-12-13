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
  sources: Array<{ id: string; type: "WALLET" | "SALARY_ACCOUNT"; name: string }>;
  destinations: Array<{
    id: string;
    type: "WALLET" | "SALARY_ACCOUNT";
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

export const getTransactions = async (): Promise<TransactionHistory> => {
  const { data } = await apiClient.get<TransactionHistory>("/transactions", {
    params: { page: 1, limit: 100 },
  });
  return data;
};
