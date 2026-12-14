export type DashboardPeriod = {
  startDate: string;
  endDate: string;
};

export type SalaryAccountSummary = {
  accounts: Array<{
    id: string;
    bankName: string;
    bankCode: string;
    accountNumber: string;
    provisioningStatus: string;
    balance: string;
  }>;
  totalBalance: string;
};

export type SalarySummary = {
  period: DashboardPeriod;
  currency: string;
  amountReceived: string;
  paymentCount: number;
};

export type AllocationSummary = {
  period: DashboardPeriod;
  currency: string;
  successfullyAllocated: string;
  walletAllocated: string;
  beneficiaryTransferred: string;
};

export type WalletSummary = {
  totalBalance: string;
  wallets: Array<{
    id: string;
    name: string;
    category: string;
    currency: string;
    targetAmount: string | null;
    balance: string;
  }>;
};

export type RemainingSalarySummary = {
  currency: string;
  balance: string;
  reserved: string;
  remaining: string;
};

export type RecentTransactionSummary = {
  id: string;
  reference: string;
  type: string;
  status: string;
  description: string | null;
  currency: string;
  amount: string | null;
  createdAt: Date;
  postedAt: Date | null;
};

export type RecentSplitSummary = {
  id: string;
  reference: string;
  trigger: "AUTOMATIC" | "MANUAL";
  status: string;
  sourceAmount: string;
  walletAllocated: string;
  beneficiaryTransferred: string;
  remainingAmount: string;
  createdAt: Date;
  completedAt: Date | null;
};

export type DashboardSummary = {
  period: DashboardPeriod;
  salaryAccount: SalaryAccountSummary;
  salary: SalarySummary;
  allocation: AllocationSummary;
  wallet: WalletSummary;
  remainingSalary: RemainingSalarySummary;
  nextExpectedSalaryDate: string | null;
  recentTransactions: RecentTransactionSummary[];
  recentSplits: RecentSplitSummary[];
};

export interface DashboardRepository {
  getSalaryAccountSummary(userId: string): Promise<SalaryAccountSummary>;
  getSalarySummary(
    userId: string,
    period: DashboardPeriod,
  ): Promise<SalarySummary>;
  getAllocationSummary(
    userId: string,
    period: DashboardPeriod,
  ): Promise<AllocationSummary>;
  getWalletSummary(userId: string): Promise<WalletSummary>;
  getRemainingSalarySummary(
    userId: string,
  ): Promise<RemainingSalarySummary>;
  getRecentTransactions(
    userId: string,
    limit: number,
  ): Promise<RecentTransactionSummary[]>;
  getRecentSplits(
    userId: string,
    limit: number,
  ): Promise<RecentSplitSummary[]>;
  getNextExpectedSalaryDate(
    userId: string,
  ): Promise<string | null>;
  getAggregate(
    userId: string,
    period: DashboardPeriod,
    limit: number,
  ): Promise<DashboardSummary>;
}
