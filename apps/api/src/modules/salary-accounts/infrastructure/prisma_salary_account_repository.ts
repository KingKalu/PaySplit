import { LedgerAccountType } from "../../../generated/prisma/client.js";
import type { PrismaClient } from "../../../generated/prisma/client.js";
import type {
  CreateSalaryAccount,
  CreateSalaryAccountWebhookEvent,
  SalaryAccount,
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
