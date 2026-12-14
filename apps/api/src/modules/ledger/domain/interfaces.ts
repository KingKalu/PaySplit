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
  reference?: string;
  userId: string;
  type: LedgerTransactionType;
  status: LedgerTransactionStatus;
  currency: string;
  description?: string | null;
  reversalOfId?: string | null;
  beneficiaryId?: string | null;
  entries: CreateLedgerEntry[];
};

export type LedgerTransactionDraft = Omit<
  CreateLedgerTransaction,
  "reference"
> & { reference: string };

export type LedgerTransactionRecord = {
  id: string;
  userId: string | null;
  reference: string;
  type: LedgerTransactionType;
  status: LedgerTransactionStatus;
  currency: string;
  description: string | null;
  reversalOfId: string | null;
  beneficiaryId: string | null;
  createdAt: Date;
  updatedAt: Date;
  postedAt: Date | null;
};

export interface LedgerRepository {
  create(transaction: LedgerTransactionDraft): Promise<LedgerTransactionRecord>;
  postPendingTransaction(
    reference: string,
  ): Promise<LedgerTransactionRecord | null>;
}
