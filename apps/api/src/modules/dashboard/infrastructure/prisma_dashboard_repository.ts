import { PrismaClient } from "../../../generated/prisma/client.js";
import { calculateLedgerBalance } from "../../../shared/domain/ledger-balance.js";
import { formatMinorUnits } from "../../../shared/domain/minor-units.js";
import { getNextExpectedSalaryDate } from "../../../shared/domain/expected-salary-date.js";
import type {
  AllocationSummary,
  DashboardPeriod,
  DashboardRepository,
  DashboardSummary,
  RecentSplitSummary,
  RecentTransactionSummary,
  RemainingSalarySummary,
  SalaryAccountSummary,
  SalarySummary,
  WalletSummary,
} from "../domain/interfaces.js";

export class PrismaDashboardRepository implements DashboardRepository {
  constructor(private readonly prisma: PrismaClient) {}

  private getDateRange(period: DashboardPeriod) {
    return {
      gte: new Date(period.startDate),
      lte: new Date(period.endDate),
    };
  }

  async getSalaryAccountSummary(userId: string): Promise<SalaryAccountSummary> {
    const accounts = await this.prisma.salaryAccount.findMany({
      where: { userId },
      include: { ledgerAccount: { select: { id: true, currency: true } } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });

    const ledgerIds = accounts
      .map((account) => account.ledgerAccount?.id)
      .filter((id): id is string => Boolean(id));
    const entries = ledgerIds.length === 0
      ? []
      : await this.prisma.ledgerEntry.groupBy({
          by: ["ledgerAccountId", "direction"],
          where: {
            ledgerAccountId: { in: ledgerIds },
            transaction: { is: { status: "POSTED" } },
          },
          _sum: { amount: true },
        });

    const entriesByAccount = new Map<string, Array<{ direction: "DEBIT" | "CREDIT"; amount: bigint }>>();
    for (const entry of entries) {
      const values = entriesByAccount.get(entry.ledgerAccountId) ?? [];
      values.push({ direction: entry.direction, amount: entry._sum.amount ?? 0n });
      entriesByAccount.set(entry.ledgerAccountId, values);
    }

    const summaries = accounts.map((account) => {
      const ledgerId = account.ledgerAccount?.id;
      const balance = ledgerId
        ? calculateLedgerBalance(entriesByAccount.get(ledgerId) ?? [], "CREDIT")
        : 0n;
      return {
        id: account.id,
        bankName: account.bankName,
        bankCode: account.bankCode,
        accountNumber: account.accountNumber,
        provisioningStatus: account.provisioningStatus,
        balance: formatMinorUnits(balance),
      };
    });

    return {
      accounts: summaries,
      totalBalance: formatMinorUnits(
        summaries.reduce((total, account) => total + this.toMinorUnits(account.balance), 0n),
      ),
    };
  }

  async getSalarySummary(
    userId: string,
    period: DashboardPeriod,
  ): Promise<SalarySummary> {
    const payments = await this.prisma.salaryPayment.findMany({
      where: { userId, confirmedAt: this.getDateRange(period) },
      select: { amountPaid: true, currency: true },
    });
    const currency = payments[0]?.currency ?? "NGN";
    const amount = payments.reduce((total, payment) => total + payment.amountPaid, 0n);
    return {
      period,
      currency,
      amountReceived: formatMinorUnits(amount),
      paymentCount: payments.length,
    };
  }

  async getAllocationSummary(
    userId: string,
    period: DashboardPeriod,
  ): Promise<AllocationSummary> {
    const allocations = await this.prisma.splitAllocation.findMany({
      where: {
        status: "SUCCEEDED",
        execution: {
          is: {
            userId,
            createdAt: this.getDateRange(period),
          },
        },
      },
      select: {
        destinationType: true,
        actualAmount: true,
        execution: { select: { currency: true } },
      },
    });
    let wallet = 0n;
    let beneficiary = 0n;
    for (const allocation of allocations) {
      const amount = allocation.actualAmount ?? 0n;
      if (allocation.destinationType === "WALLET") wallet += amount;
      else beneficiary += amount;
    }
    return {
      period,
      currency: allocations[0]?.execution.currency ?? "NGN",
      successfullyAllocated: formatMinorUnits(wallet + beneficiary),
      walletAllocated: formatMinorUnits(wallet),
      beneficiaryTransferred: formatMinorUnits(beneficiary),
    };
  }

  async getWalletSummary(userId: string): Promise<WalletSummary> {
    const wallets = await this.prisma.wallet.findMany({
      where: { userId, deletedAt: null },
      include: { ledgerAccount: { select: { id: true } } },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    });
    const ledgerIds = wallets
      .map((wallet) => wallet.ledgerAccount?.id)
      .filter((id): id is string => Boolean(id));
    const entries = ledgerIds.length === 0
      ? []
      : await this.prisma.ledgerEntry.groupBy({
          by: ["ledgerAccountId", "direction"],
          where: {
            ledgerAccountId: { in: ledgerIds },
            transaction: { is: { status: "POSTED" } },
          },
          _sum: { amount: true },
        });
    const entriesByWallet = new Map<string, Array<{ direction: "DEBIT" | "CREDIT"; amount: bigint }>>();
    for (const entry of entries) {
      const values = entriesByWallet.get(entry.ledgerAccountId) ?? [];
      values.push({ direction: entry.direction, amount: entry._sum.amount ?? 0n });
      entriesByWallet.set(entry.ledgerAccountId, values);
    }

    const summaries = wallets.map((wallet) => {
      const ledgerId = wallet.ledgerAccount?.id;
      const balance = ledgerId
        ? calculateLedgerBalance(entriesByWallet.get(ledgerId) ?? [], "CREDIT")
        : 0n;
      return {
        id: wallet.id,
        name: wallet.name,
        category: wallet.category,
        currency: wallet.currency,
        targetAmount: wallet.targetAmount?.toString() ?? null,
        balance: formatMinorUnits(balance),
      };
    });

    return {
      totalBalance: formatMinorUnits(
        summaries.reduce((total, wallet) => total + this.toMinorUnits(wallet.balance), 0n),
      ),
      wallets: summaries,
    };
  }

  async getRemainingSalarySummary(
    userId: string,
  ): Promise<RemainingSalarySummary> {
    const salary = await this.getSalaryAccountSummary(userId);
    const accounts = await this.prisma.salaryAccount.findMany({
      where: { userId },
      select: { id: true, ledgerAccount: { select: { id: true, currency: true } } },
    });
    const reserved = await this.prisma.splitAllocation.aggregate({
      where: {
        status: "PENDING",
        execution: {
          is: {
            salaryAccountId: { in: accounts.map((account) => account.id) },
          },
        },
      },
      _sum: { requestedAmount: true },
    });
    const reservedAmount = reserved._sum.requestedAmount ?? 0n;
    const balance = this.toMinorUnits(salary.totalBalance);
    const remaining = balance - reservedAmount < 0n ? 0n : balance - reservedAmount;
    const currency =
      accounts.find((account) => account.ledgerAccount)?.ledgerAccount?.currency ??
      "NGN";
    return {
      currency,
      balance: formatMinorUnits(balance),
      reserved: formatMinorUnits(reservedAmount),
      remaining: formatMinorUnits(remaining),
    };
  }

  async getRecentTransactions(
    userId: string,
    limit: number,
  ): Promise<RecentTransactionSummary[]> {
    const transactions = await this.prisma.ledgerTransaction.findMany({
      where: { userId },
      select: {
        id: true,
        reference: true,
        type: true,
        status: true,
        description: true,
        currency: true,
        createdAt: true,
        postedAt: true,
        entries: {
          where: { direction: "CREDIT" },
          select: { amount: true },
        },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit,
    });
    return transactions.map((transaction) => ({
      id: transaction.id,
      reference: transaction.reference,
      type: transaction.type,
      status: transaction.status,
      description: transaction.description,
      currency: transaction.currency,
      amount: transaction.entries.length === 0
        ? null
        : formatMinorUnits(
            transaction.entries.reduce((total, entry) => total + entry.amount, 0n),
          ),
      createdAt: transaction.createdAt,
      postedAt: transaction.postedAt,
    }));
  }

  async getRecentSplits(
    userId: string,
    limit: number,
  ): Promise<RecentSplitSummary[]> {
    const executions = await this.prisma.splitExecution.findMany({
      where: { userId },
      include: {
        allocations: {
          select: {
            destinationType: true,
            status: true,
            actualAmount: true,
          },
        },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit,
    });
    return executions.map((execution) => {
      let wallet = 0n;
      let beneficiary = 0n;
      for (const allocation of execution.allocations) {
        if (allocation.status !== "SUCCEEDED") continue;
        const amount = allocation.actualAmount ?? 0n;
        if (allocation.destinationType === "WALLET") wallet += amount;
        else beneficiary += amount;
      }
      return {
        id: execution.id,
        reference: execution.reference,
        trigger: execution.trigger,
        status: execution.status,
        sourceAmount: formatMinorUnits(execution.sourceAmount),
        walletAllocated: formatMinorUnits(wallet),
        beneficiaryTransferred: formatMinorUnits(beneficiary),
        remainingAmount: formatMinorUnits(execution.remainingAmount),
        createdAt: execution.createdAt,
        completedAt: execution.completedAt,
      };
    });
  }

  async getNextExpectedSalaryDate(userId: string): Promise<string | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { expectedSalaryDay: true },
    });
    return getNextExpectedSalaryDate(user?.expectedSalaryDay ?? null);
  }

  async getAggregate(
    userId: string,
    period: DashboardPeriod,
    limit: number,
  ): Promise<DashboardSummary> {
    const [
      salaryAccount,
      salary,
      allocation,
      wallet,
      remainingSalary,
      nextExpectedSalaryDate,
      recentTransactions,
      recentSplits,
    ] = await Promise.all([
      this.getSalaryAccountSummary(userId),
      this.getSalarySummary(userId, period),
      this.getAllocationSummary(userId, period),
      this.getWalletSummary(userId),
      this.getRemainingSalarySummary(userId),
      this.getNextExpectedSalaryDate(userId),
      this.getRecentTransactions(userId, limit),
      this.getRecentSplits(userId, limit),
    ]);
    return {
      period,
      salaryAccount,
      salary,
      allocation,
      wallet,
      remainingSalary,
      nextExpectedSalaryDate,
      recentTransactions,
      recentSplits,
    };
  }

  private toMinorUnits(amount: string): bigint {
    const [major, minor = "00"] = amount.split(".");
    return BigInt(major) * 100n + BigInt(minor.padEnd(2, "0").slice(0, 2));
  }
}
