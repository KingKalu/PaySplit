import {
  LedgerEntryDirection,
  Prisma,
  PrismaClient,
} from "../../../generated/prisma/client.js";
import { formatMinorUnits } from "../../../shared/domain/minor-units.js";
import type {
  Transaction,
  TransactionDestination,
  TransactionFilters,
  TransactionHistory,
  TransactionRepository,
} from "../domain/interfaces.js";
import { getTransactionDateRange } from "../domain/policy.js";

const transactionSelect = {
  id: true,
  reference: true,
  type: true,
  status: true,
  description: true,
  currency: true,
  createdAt: true,
  postedAt: true,
  beneficiary: { select: { id: true, name: true } },
  entries: {
    select: {
      direction: true,
      amount: true,
      ledgerAccount: {
        select: {
          walletId: true,
          salaryAccountId: true,
          wallet: { select: { name: true } },
          salaryAccount: { select: { bankName: true } },
        },
      },
    },
  },
} satisfies Prisma.LedgerTransactionSelect;

type TransactionRecord = Prisma.LedgerTransactionGetPayload<{
  select: typeof transactionSelect;
}>;

export class PrismaTransactionRepository implements TransactionRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findById(
    userId: string,
    transactionId: string,
  ): Promise<Transaction | null> {
    const record = await this.prisma.ledgerTransaction.findFirst({
      where: { id: transactionId, userId },
      select: transactionSelect,
    });

    return record ? this.toTransaction(record) : null;
  }

  findHistory(
    userId: string,
    filters: TransactionFilters,
  ): Promise<TransactionHistory> {
    const where = this.buildWhere(userId, filters);
    const skip = (filters.page - 1) * filters.limit;

    return this.prisma.$transaction(
      async (transaction) => {
        const [total, records] = await Promise.all([
          transaction.ledgerTransaction.count({ where }),
          transaction.ledgerTransaction.findMany({
            where,
            select: transactionSelect,
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            skip,
            take: filters.limit,
          }),
        ]);

        return {
          transactions: records.map((record) => this.toTransaction(record)),
          page: filters.page,
          limit: filters.limit,
          total,
          totalPages: Math.ceil(total / filters.limit),
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  private buildWhere(
    userId: string,
    filters: TransactionFilters,
  ): Prisma.LedgerTransactionWhereInput {
    const dateRange = getTransactionDateRange(
      filters.startDate,
      filters.endDate,
    );
    const conditions: Prisma.LedgerTransactionWhereInput[] = [];
    if (filters.destinationId) {
      conditions.push({
        OR: [
          { beneficiaryId: filters.destinationId },
          {
            entries: {
              some: {
                direction: LedgerEntryDirection.CREDIT,
                ledgerAccount: {
                  OR: [
                    { walletId: filters.destinationId },
                    { salaryAccountId: filters.destinationId },
                  ],
                },
              },
            },
          },
        ],
      });
    }
    if (filters.walletId) {
      conditions.push({
        entries: {
          some: {
            ledgerAccount: { walletId: filters.walletId },
            ...(filters.direction
              ? {
                  direction:
                    filters.direction === "IN"
                      ? LedgerEntryDirection.CREDIT
                      : LedgerEntryDirection.DEBIT,
                }
              : {}),
          },
        },
      });
    }
    if (filters.destinationType === "WALLET") {
      conditions.push({
        entries: {
          some: {
            ledgerAccount: { walletId: { not: null } },
          },
        },
      });
    } else if (filters.destinationType === "BENEFICIARY") {
      conditions.push({ beneficiaryId: { not: null } });
    }
    if (filters.search) {
      conditions.push({
        OR: [
          {
            reference: {
              contains: filters.search,
              mode: "insensitive",
            },
          },
          {
            description: {
              contains: filters.search,
              mode: "insensitive",
            },
          },
        ],
      });
    }

    return {
      userId,
      ...(filters.type ? { type: filters.type } : {}),
      ...(filters.status ? { status: filters.status } : {}),
      ...(dateRange ? { createdAt: dateRange } : {}),
      ...(conditions.length > 0 ? { AND: conditions } : {}),
    };
  }

  private toTransaction(record: TransactionRecord): Transaction {
    const credits = record.entries.filter(
      (entry) => entry.direction === LedgerEntryDirection.CREDIT,
    );
    const debits = record.entries.filter(
      (entry) => entry.direction === LedgerEntryDirection.DEBIT,
    );
    const amount =
      credits.length > 0
        ? credits.reduce((total, entry) => total + entry.amount, 0n)
        : null;
    const ledgerDestinations = credits
      .map((entry) => this.toDestination(entry.ledgerAccount))
      .filter(
        (destination): destination is TransactionDestination =>
          destination !== null,
      );
    const beneficiaryDestination: TransactionDestination | null =
      record.beneficiary
        ? {
            id: record.beneficiary.id,
            type: "BENEFICIARY",
            name: record.beneficiary.name,
          }
        : null;
    const destinations = beneficiaryDestination
      ? [...ledgerDestinations, beneficiaryDestination]
      : ledgerDestinations;
    const sources = debits
      .map((entry) => this.toDestination(entry.ledgerAccount))
      .filter((source): source is TransactionDestination => source !== null);

    return {
      id: record.id,
      reference: record.reference,
      type: record.type,
      status: record.status,
      description: record.description,
      currency: record.currency,
      amount: amount === null ? null : formatMinorUnits(amount),
      sources,
      destinations,
      createdAt: record.createdAt,
      postedAt: record.postedAt,
    };
  }

  private toDestination(account: {
    walletId: string | null;
    salaryAccountId: string | null;
    wallet: { name: string } | null;
    salaryAccount: { bankName: string } | null;
  }): TransactionDestination | null {
    if (account.walletId && account.wallet) {
      return {
        id: account.walletId,
        type: "WALLET",
        name: account.wallet.name,
      };
    }
    if (account.salaryAccountId && account.salaryAccount) {
      return {
        id: account.salaryAccountId,
        type: "SALARY_ACCOUNT",
        name: account.salaryAccount.bankName,
      };
    }

    return null;
  }
}
