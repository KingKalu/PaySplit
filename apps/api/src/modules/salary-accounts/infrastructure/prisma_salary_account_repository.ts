import { LedgerAccountType } from "../../../generated/prisma/client.js";
import type { PrismaClient } from "../../../generated/prisma/client.js";
import { calculateLedgerBalance } from "../../../shared/domain/ledger-balance.js";
import { formatMinorUnits } from "../../../shared/domain/minor-units.js";
import type {
  CreateSalaryAccount,
  CreateSalaryAccountWebhookEvent,
  SalaryAccount,
  SalaryAccountWithBalance,
  SalaryAccountRepository,
} from "../domain/interfaces.js";

export class PrismaSalaryAccountRepository implements SalaryAccountRepository {
  constructor(private readonly prisma: PrismaClient) {}

  findByUserId(userId: string): Promise<SalaryAccount[]> {
    return this.prisma.salaryAccount.findMany({
      where: { userId },
      orderBy: { createdAt: "asc" },
    });
  }

  async findByUserIdWithBalances(
    userId: string,
  ): Promise<SalaryAccountWithBalance[]> {
    const accounts = await this.prisma.salaryAccount.findMany({
      where: { userId },
      include: { ledgerAccount: { select: { id: true } } },
      orderBy: { createdAt: "asc" },
    });
    const accountIds = accounts.map((account) => {
      if (!account.ledgerAccount) {
        throw new Error(`Salary account ${account.id} has no ledger account`);
      }
      return account.ledgerAccount.id;
    });
    const groupedEntries =
      accountIds.length === 0
        ? []
        : await this.prisma.ledgerEntry.groupBy({
            by: ["ledgerAccountId", "direction"],
            where: {
              ledgerAccountId: { in: accountIds },
              transaction: { is: { status: "POSTED" } },
            },
            _sum: { amount: true },
          });
    const entriesByAccount = new Map<
      string,
      Array<{ direction: "DEBIT" | "CREDIT"; amount: bigint }>
    >();

    for (const entry of groupedEntries) {
      const entries = entriesByAccount.get(entry.ledgerAccountId) ?? [];
      entries.push({
        direction: entry.direction,
        amount: entry._sum.amount ?? 0n,
      });
      entriesByAccount.set(entry.ledgerAccountId, entries);
    }

    return accounts.map((account) => ({
      ...account,
      balance: formatMinorUnits(
        calculateLedgerBalance(
          entriesByAccount.get(account.ledgerAccount?.id ?? "") ?? [],
          "CREDIT",
        ),
      ),
    }));
  }

  async recordWebhookEvent(
    event: CreateSalaryAccountWebhookEvent,
  ): Promise<boolean> {
    const result = await this.prisma.salaryAccountWebhookEvent.createMany({
      data: event,
      skipDuplicates: true,
    });

    return result.count > 0;
  }

  async createMany(accounts: CreateSalaryAccount[]): Promise<SalaryAccount[]> {
    if (accounts.length === 0) {
      return [];
    }

    const { userId, providerReference } = accounts[0];
    if (
      accounts.some(
        (account) =>
          account.userId !== userId ||
          account.providerReference !== providerReference,
      )
    ) {
      throw new Error(
        "A salary account batch must belong to one user and provider reference",
      );
    }

    return this.prisma.$transaction(async (transaction) => {
      await transaction.salaryAccount.createMany({
        data: accounts,
        skipDuplicates: true,
      });

      const savedAccounts = await transaction.salaryAccount.findMany({
        where: { userId, providerReference },
        orderBy: { createdAt: "asc" },
      });
      await transaction.ledgerAccount.createMany({
        data: savedAccounts.map((account) => ({
          userId: account.userId,
          salaryAccountId: account.id,
          type: LedgerAccountType.SALARY_ACCOUNT,
          currency: "NGN",
        })),
        skipDuplicates: true,
      });

      return savedAccounts;
    });
  }
}
