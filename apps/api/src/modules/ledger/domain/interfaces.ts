export type LedgerTransactionType =
  | "SALARY_RECEIPT"
  | "WALLET_ALLOCATION"
  | "WALLET_RETURN"
  | "BENEFICIARY_TRANSFER"
  | "FEE"
  | "REVERSAL"
  | "OTHER";

export type LedgerTransactionStatus = "PENDING" | "POSTED" | "FAILED";

export type LedgerEntryDirection = "DEBIT" | "CREDIT";

export type CreateLedgerEntry = {
  accountId: string;
  direction: LedgerEntryDirection;
  amount: bigint;
};

export type CreateLedgerTransaction = {
  reference: string;
  type: LedgerTransactionType;
  status: LedgerTransactionStatus;
  currency: string;
  description?: string | null;
  reversalOfId?: string | null;
  entries: CreateLedgerEntry[];
};

export type LedgerTransactionRecord = {
  id: string;
  reference: string;
  type: LedgerTransactionType;
  status: LedgerTransactionStatus;
  currency: string;
  description: string | null;
  reversalOfId: string | null;
  createdAt: Date;
  updatedAt: Date;
  postedAt: Date | null;
};

export interface LedgerRepository {
  create(
    transaction: CreateLedgerTransaction,
  ): Promise<LedgerTransactionRecord>;
  postPendingTransaction(
    reference: string,
  ): Promise<LedgerTransactionRecord | null>;
}
