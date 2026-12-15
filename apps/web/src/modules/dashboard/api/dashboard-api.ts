import { apiClient } from "../../../lib/api/client";

export type DashboardPeriod = {
  startDate: string;
  endDate: string;
};

export type DashboardSummary = {
  period: DashboardPeriod;
  salaryAccount: {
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
  salary: {
    period: DashboardPeriod;
    currency: string;
    amountReceived: string;
    paymentCount: number;
  };
  allocation: {
    period: DashboardPeriod;
    currency: string;
    successfullyAllocated: string;
    walletAllocated: string;
    beneficiaryTransferred: string;
  };
  wallet: {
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
  remainingSalary: {
    currency: string;
    balance: string;
    reserved: string;
    remaining: string;
  };
  nextExpectedSalaryDate: string | null;
  recentTransactions: Array<{
    id: string;
    reference: string;
    type: string;
    status: string;
    description: string | null;
    currency: string;
    amount: string | null;
    createdAt: string;
    postedAt: string | null;
  }>;
  recentSplits: Array<{
    id: string;
    reference: string;
    trigger: "AUTOMATIC" | "MANUAL";
    status: string;
    sourceAmount: string;
    walletAllocated: string;
    beneficiaryTransferred: string;
    remainingAmount: string;
    createdAt: string;
    completedAt: string | null;
  }>;
};

export const getDashboardSummary = async (
  period: DashboardPeriod,
): Promise<DashboardSummary> => {
  const { data } = await apiClient.get<DashboardSummary>("/dashboard/summary", {
    params: { ...period, limit: 10 },
  });
  return data;
};
