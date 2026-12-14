import type {
  LedgerTransactionStatus,
  LedgerTransactionType,
} from "../../ledger/domain/interfaces.js";

export type TransactionDestination = {
  id: string;
  type: "WALLET" | "SALARY_ACCOUNT" | "BENEFICIARY";
  name: string;
};

export type Transaction = {
  id: string;
  reference: string;
  type: LedgerTransactionType;
  status: LedgerTransactionStatus;
  description: string | null;
  currency: string;
  amount: string | null;
  sources: TransactionDestination[];
  destinations: TransactionDestination[];
  createdAt: Date;
  postedAt: Date | null;
};

export type TransactionFilters = {
  type?: LedgerTransactionType;
  status?: LedgerTransactionStatus;
  destinationType?: "WALLET" | "BENEFICIARY";
  destinationId?: string;
  walletId?: string;
  direction?: "IN" | "OUT";
  startDate?: string;
  endDate?: string;
  search?: string;
  page: number;
  limit: number;
};

export type TransactionHistory = {
  transactions: Transaction[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export interface TransactionRepository {
  findById(userId: string, transactionId: string): Promise<Transaction | null>;
  findHistory(
    userId: string,
    filters: TransactionFilters,
  ): Promise<TransactionHistory>;
}
