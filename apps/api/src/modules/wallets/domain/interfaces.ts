export type WalletCategory =
  | "SAVINGS"
  | "EMERGENCY"
  | "RENT"
  | "BILLS"
  | "EDUCATION"
  | "TRAVEL"
  | "INVESTMENT"
  | "OTHER";

export type Wallet = {
  id: string;
  userId: string;
  name: string;
  category: WalletCategory;
  targetAmount: string | null;
  description: string | null;
  currency: string;
  balance: string;
  createdAt: Date;
  updatedAt: Date;
};

export type WalletActivitySummary = {
  totalAllocated: string;
  totalMovedBack: string;
};

export type WalletDetails = {
  wallet: Wallet;
  activitySummary: WalletActivitySummary;
};

export type WalletMovement = {
  id: string;
  reference: string;
  walletId: string;
  salaryAccountId: string;
  amount: string;
  currency: string;
  status: "POSTED";
  settlement: "INTERNAL_LEDGER_ONLY";
  createdAt: Date;
  postedAt: Date;
};

export type CreateWallet = {
  name: string;
  category: WalletCategory;
  targetAmount?: string | null;
  description?: string | null;
};

export type UpdateWallet = {
  name?: string;
  category?: WalletCategory;
  targetAmount?: string | null;
  description?: string | null;
};

export type WalletDeletionResult =
  "DELETED" | "NOT_FOUND" | "NON_ZERO_BALANCE" | "PENDING_TRANSACTIONS";

export interface WalletRepository {
  create(userId: string, wallet: CreateWallet): Promise<Wallet>;
  findAllByUserId(userId: string): Promise<Wallet[]>;
  findById(userId: string, walletId: string): Promise<Wallet | null>;
  findDetailsById(
    userId: string,
    walletId: string,
  ): Promise<WalletDetails | null>;
  moveToSalary(
    userId: string,
    walletId: string,
    amount: bigint,
    idempotencyKey: string,
  ): Promise<WalletMovement>;
  updateById(
    userId: string,
    walletId: string,
    update: UpdateWallet,
  ): Promise<Wallet | null>;
  deleteIfSafe(userId: string, walletId: string): Promise<WalletDeletionResult>;
}
