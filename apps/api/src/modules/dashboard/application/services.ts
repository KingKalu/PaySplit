import type {
  DashboardPeriod,
  DashboardRepository,
  DashboardSummary,
  SalaryAccountSummary,
  SalarySummary,
  AllocationSummary,
  WalletSummary,
  RemainingSalarySummary,
  RecentTransactionSummary,
  RecentSplitSummary,
} from "../domain/interfaces.js";

export class DashboardService {
  constructor(private readonly repository: DashboardRepository) {}

  getSalaryAccount(userId: string): Promise<SalaryAccountSummary> {
    return this.repository.getSalaryAccountSummary(userId);
  }

  getSalary(
    userId: string,
    period: DashboardPeriod,
  ): Promise<SalarySummary> {
    return this.repository.getSalarySummary(userId, period);
  }

  getAllocation(
    userId: string,
    period: DashboardPeriod,
  ): Promise<AllocationSummary> {
    return this.repository.getAllocationSummary(userId, period);
  }

  getWallet(userId: string): Promise<WalletSummary> {
    return this.repository.getWalletSummary(userId);
  }

  getRemainingSalary(
    userId: string,
  ): Promise<RemainingSalarySummary> {
    return this.repository.getRemainingSalarySummary(userId);
  }

  getRecentTransactions(
    userId: string,
    limit: number,
  ): Promise<RecentTransactionSummary[]> {
    return this.repository.getRecentTransactions(userId, limit);
  }

  getRecentSplits(
    userId: string,
    limit: number,
  ): Promise<RecentSplitSummary[]> {
    return this.repository.getRecentSplits(userId, limit);
  }

  getNextExpectedSalaryDate(
    userId: string,
  ): Promise<string | null> {
    return this.repository.getNextExpectedSalaryDate(userId);
  }

  getAggregate(
    userId: string,
    period: DashboardPeriod,
    limit: number,
  ): Promise<DashboardSummary> {
    return this.repository.getAggregate(userId, period, limit);
  }
}
