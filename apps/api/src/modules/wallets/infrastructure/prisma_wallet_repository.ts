import {
  LedgerEntryDirection,
  LedgerAccountType,
  LedgerTransactionStatus,
  LedgerTransactionType,
  Prisma,
  PrismaClient,
} from "../../../generated/prisma/client.js";
import { HttpError } from "../../../core/http/error-handler.js";
import { calculateLedgerBalance } from "../../../shared/domain/ledger-balance.js";
import { formatMinorUnits } from "../../../shared/domain/minor-units.js";
import { generateTransactionReference } from "../../../shared/domain/transaction-reference.js";
import { getWalletDeletionResult } from "../domain/policy.js";
import type {
  CreateWallet,
  UpdateWallet,
  Wallet,
  WalletDetails,
  WalletDeletionResult,
  WalletMovement,
  WalletRepository,
} from "../domain/interfaces.js";

const walletSelect = {
  id: true,
  userId: true,
  name: true,
  category: true,
  targetAmount: true,
  description: true,
  currency: true,
  createdAt: true,
  updatedAt: true,
  ledgerAccount: { select: { id: true } },
} satisfies Prisma.WalletSelect;

type WalletRecord = Prisma.WalletGetPayload<{ select: typeof walletSelect }>;
type DatabaseClient = PrismaClient | Prisma.TransactionClient;

const movementSelect = {
  id: true,
  reference: true,
  type: true,
  status: true,
  currency: true,
  createdAt: true,
  postedAt: true,
  entries: {
    select: {
      direction: true,
      amount: true,
      ledgerAccount: {
        select: { walletId: true, salaryAccountId: true },
      },
    },
  },
} satisfies Prisma.LedgerTransactionSelect;

type MovementRecord = Prisma.LedgerTransactionGetPayload<{
  select: typeof movementSelect;
}>;

const isUniqueConstraintError = (error: unknown): error is { code: "P2002" } =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === "P2002";

const isSerializationConflict = (error: unknown): error is { code: "P2034" } =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === "P2034";

const retrySerializationConflict = async <T>(
  operation: () => Promise<T>,
): Promise<T> => {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      if (!isSerializationConflict(error) || attempt >= 2) {
        throw error;
      }
    }
  }
};

export class PrismaWalletRepository implements WalletRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(userId: string, wallet: CreateWallet): Promise<Wallet> {
    const record = await this.prisma.wallet.create({
      data: {
        userId,
        name: wallet.name,
        category: wallet.category,
        targetAmount: wallet.targetAmount ?? null,
        description: wallet.description ?? null,
        currency: "NGN",
        ledgerAccount: {
          create: {
            userId,
            type: LedgerAccountType.WALLET,
            currency: "NGN",
          },
        },
      },
      select: walletSelect,
    });

    return this.toWallet(record, 0n);
  }

  findAllByUserId(userId: string): Promise<Wallet[]> {
    return this.prisma.$transaction(
      async (transaction) => {
        const records = await transaction.wallet.findMany({
          where: { userId, deletedAt: null },
          select: walletSelect,
          orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        });

        return this.addBalances(transaction, records);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async findById(userId: string, walletId: string): Promise<Wallet | null> {
    return this.prisma.$transaction(
      async (transaction) => {
        const record = await transaction.wallet.findFirst({
          where: { id: walletId, userId, deletedAt: null },
          select: walletSelect,
        });
        if (!record) {
          return null;
        }

        const [wallet] = await this.addBalances(transaction, [record]);
        return wallet;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async findDetailsById(
    userId: string,
    walletId: string,
  ): Promise<WalletDetails | null> {
    return this.prisma.$transaction(
      async (transaction) => {
        const record = await transaction.wallet.findFirst({
          where: { id: walletId, userId, deletedAt: null },
          select: walletSelect,
        });
        if (!record) {
          return null;
        }
        if (!record.ledgerAccount) {
          throw new Error(`Wallet ${walletId} has no ledger account`);
        }

        const [wallet] = await this.addBalances(transaction, [record]);
        const [allocated, movedBack] = await Promise.all([
          transaction.ledgerEntry.aggregate({
            where: {
              ledgerAccountId: record.ledgerAccount.id,
              direction: LedgerEntryDirection.CREDIT,
              transaction: {
                is: {
                  status: LedgerTransactionStatus.POSTED,
                  type: LedgerTransactionType.WALLET_ALLOCATION,
                },
              },
            },
            _sum: { amount: true },
          }),
          transaction.ledgerEntry.aggregate({
            where: {
              ledgerAccountId: record.ledgerAccount.id,
              direction: LedgerEntryDirection.DEBIT,
              transaction: {
                is: {
                  status: LedgerTransactionStatus.POSTED,
                  type: LedgerTransactionType.WALLET_RETURN,
                },
              },
            },
            _sum: { amount: true },
          }),
        ]);

        return {
          wallet,
          activitySummary: {
            totalAllocated: formatMinorUnits(allocated._sum.amount ?? 0n),
            totalMovedBack: formatMinorUnits(movedBack._sum.amount ?? 0n),
          },
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async moveToSalary(
    userId: string,
    walletId: string,
    amount: bigint,
    idempotencyKey: string,
  ): Promise<WalletMovement> {
    if (amount <= 0n) {
      throw new HttpError(400, "Movement amount must be positive");
    }

    try {
      return await retrySerializationConflict(() =>
        this.prisma.$transaction(
          async (transaction) => {
            const existing = await transaction.ledgerTransaction.findUnique({
              where: {
                userId_idempotencyKey: { userId, idempotencyKey },
              },
              select: movementSelect,
            });
            if (existing) {
              return this.getIdempotentMovement(existing, walletId, amount);
            }

            const wallet = await transaction.wallet.findFirst({
              where: { id: walletId, userId, deletedAt: null },
              select: {
                id: true,
                name: true,
                currency: true,
                ledgerAccount: { select: { id: true, currency: true } },
              },
            });
            if (!wallet) {
              throw new HttpError(404, "Wallet not found");
            }
            if (!wallet.ledgerAccount) {
              throw new Error(`Wallet ${wallet.id} has no ledger account`);
            }

            if (!(await this.isFinanciallyEligible(transaction, userId))) {
              throw new HttpError(
                403,
                "Email verification and verified KYC are required for financial operations",
              );
            }

            const salaryAccount = await transaction.salaryAccount.findFirst({
              where: { userId, provisioningStatus: "ACTIVE" },
              orderBy: [{ createdAt: "asc" }, { id: "asc" }],
              select: {
                id: true,
                provisioningStatus: true,
                ledgerAccount: { select: { id: true, currency: true } },
              },
            });
            if (!salaryAccount?.ledgerAccount) {
              throw new HttpError(409, "An active salary account is required");
            }
            if (
              wallet.currency !== salaryAccount.ledgerAccount.currency ||
              wallet.ledgerAccount.currency !==
                salaryAccount.ledgerAccount.currency
            ) {
              throw new HttpError(
                409,
                "Wallet and salary account currencies must match",
              );
            }

            const accountIds = [
              wallet.ledgerAccount.id,
              salaryAccount.ledgerAccount.id,
            ];
            await this.lockLedgerAccounts(transaction, accountIds);

            const pendingTransaction =
              await transaction.ledgerTransaction.findFirst({
                where: {
                  status: LedgerTransactionStatus.PENDING,
                  entries: {
                    some: { ledgerAccountId: wallet.ledgerAccount.id },
                  },
                },
                select: { id: true },
              });
            if (pendingTransaction) {
              throw new HttpError(
                409,
                "Wallet has pending transactions and cannot be moved",
              );
            }

            const balance = await this.getBalance(
              transaction,
              wallet.ledgerAccount.id,
            );
            if (amount > balance) {
              throw new HttpError(409, "Insufficient Wallet balance");
            }

            const record = await transaction.ledgerTransaction.create({
              data: {
                userId,
                reference: generateTransactionReference(),
                idempotencyKey,
                type: LedgerTransactionType.WALLET_RETURN,
                status: LedgerTransactionStatus.POSTED,
                currency: wallet.currency,
                description: `Moved from ${wallet.name} to salary account`,
                postedAt: new Date(),
                entries: {
                  create: [
                    {
                      ledgerAccountId: wallet.ledgerAccount.id,
                      direction: LedgerEntryDirection.DEBIT,
                      amount,
                    },
                    {
                      ledgerAccountId: salaryAccount.ledgerAccount.id,
                      direction: LedgerEntryDirection.CREDIT,
                      amount,
                    },
                  ],
                },
              },
              select: movementSelect,
            });
            return this.toMovement(record);
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        ),
      );
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        const existing = await this.prisma.ledgerTransaction.findUnique({
          where: {
            userId_idempotencyKey: { userId, idempotencyKey },
          },
          select: movementSelect,
        });
        if (existing) {
          return this.getIdempotentMovement(existing, walletId, amount);
        }
      }
      throw error;
    }
  }

  async updateById(
    userId: string,
    walletId: string,
    update: UpdateWallet,
  ): Promise<Wallet | null> {
    return this.prisma.$transaction(
      async (transaction) => {
        const result = await transaction.wallet.updateMany({
          where: { id: walletId, userId, deletedAt: null },
          data: update,
        });
        if (result.count === 0) {
          return null;
        }

        const record = await transaction.wallet.findFirst({
          where: { id: walletId, userId, deletedAt: null },
          select: walletSelect,
        });
        if (!record) {
          return null;
        }

        const [wallet] = await this.addBalances(transaction, [record]);
        return wallet;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async deleteIfSafe(
    userId: string,
    walletId: string,
  ): Promise<WalletDeletionResult> {
    return this.prisma.$transaction(
      async (transaction) => {
        const wallet = await transaction.wallet.findFirst({
          where: { id: walletId, userId, deletedAt: null },
          select: { id: true, ledgerAccount: { select: { id: true } } },
        });
        if (!wallet) {
          return "NOT_FOUND";
        }
        if (!wallet.ledgerAccount) {
          throw new Error(`Wallet ${wallet.id} has no ledger account`);
        }

        const accountId = wallet.ledgerAccount.id;
        const [balance, pendingTransaction] = await Promise.all([
          this.getBalance(transaction, accountId),
          transaction.ledgerTransaction.findFirst({
            where: {
              status: LedgerTransactionStatus.PENDING,
              entries: { some: { ledgerAccountId: accountId } },
            },
            select: { id: true },
          }),
        ]);
        const deletionResult = getWalletDeletionResult(
          balance,
          pendingTransaction !== null,
        );
        if (deletionResult !== "DELETED") {
          return deletionResult;
        }

        const result = await transaction.wallet.updateMany({
          where: { id: walletId, userId, deletedAt: null },
          data: { deletedAt: new Date() },
        });
        return result.count === 1 ? "DELETED" : "NOT_FOUND";
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  private async addBalances(
    client: DatabaseClient,
    records: WalletRecord[],
  ): Promise<Wallet[]> {
    if (records.length === 0) {
      return [];
    }
    const accountIds = records.map((record) => {
      if (!record.ledgerAccount) {
        throw new Error(`Wallet ${record.id} has no ledger account`);
      }
      return record.ledgerAccount.id;
    });
    const groupedEntries = await client.ledgerEntry.groupBy({
      by: ["ledgerAccountId", "direction"],
      where: {
        ledgerAccountId: { in: accountIds },
        transaction: { is: { status: LedgerTransactionStatus.POSTED } },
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

    return records.map((record) => {
      if (!record.ledgerAccount) {
        throw new Error(`Wallet ${record.id} has no ledger account`);
      }

      const balance = calculateLedgerBalance(
        entriesByAccount.get(record.ledgerAccount.id) ?? [],
        "CREDIT",
      );
      return this.toWallet(record, balance);
    });
  }

  private async getBalance(
    client: Prisma.TransactionClient,
    accountId: string,
  ): Promise<bigint> {
    const groupedEntries = await client.ledgerEntry.groupBy({
      by: ["direction"],
      where: {
        ledgerAccountId: accountId,
        transaction: { is: { status: LedgerTransactionStatus.POSTED } },
      },
      _sum: { amount: true },
    });

    return calculateLedgerBalance(
      groupedEntries.map((entry) => ({
        direction: entry.direction,
        amount: entry._sum.amount ?? 0n,
      })),
      "CREDIT",
    );
  }

  private async isFinanciallyEligible(
    transaction: Prisma.TransactionClient,
    userId: string,
  ): Promise<boolean> {
    const user = await transaction.user.findUnique({
      where: { id: userId },
      select: {
        emailVerified: true,
        kycVerifications: {
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: 1,
          select: { status: true },
        },
      },
    });
    return (
      user?.emailVerified === true &&
      user.kycVerifications[0]?.status === "VERIFIED"
    );
  }

  private async lockLedgerAccounts(
    transaction: Prisma.TransactionClient,
    accountIds: string[],
  ): Promise<void> {
    const uniqueIds = [...new Set(accountIds)];
    await transaction.$queryRaw<Array<{ id: string }>>`
      SELECT "id"
      FROM "LedgerAccount"
      WHERE "id" IN (${Prisma.join(uniqueIds)})
      ORDER BY "id"
      FOR UPDATE
    `;
  }

  private getIdempotentMovement(
    record: MovementRecord,
    walletId: string,
    amount: bigint,
  ): WalletMovement {
    if (record.type !== LedgerTransactionType.WALLET_RETURN) {
      throw new HttpError(
        409,
        "Idempotency key has already been used for a different operation",
      );
    }
    const movement = this.toMovement(record);
    if (
      movement.walletId !== walletId ||
      movement.amount !== formatMinorUnits(amount)
    ) {
      throw new HttpError(
        409,
        "Idempotency key has already been used for a different Wallet movement",
      );
    }
    return movement;
  }

  private toMovement(record: MovementRecord): WalletMovement {
    const debit = record.entries.find(
      (entry) =>
        entry.direction === LedgerEntryDirection.DEBIT &&
        entry.ledgerAccount.walletId !== null,
    );
    const credit = record.entries.find(
      (entry) =>
        entry.direction === LedgerEntryDirection.CREDIT &&
        entry.ledgerAccount.salaryAccountId !== null,
    );
    if (
      record.type !== LedgerTransactionType.WALLET_RETURN ||
      record.status !== LedgerTransactionStatus.POSTED ||
      !debit?.ledgerAccount.walletId ||
      !credit?.ledgerAccount.salaryAccountId ||
      record.postedAt === null ||
      debit.amount !== credit.amount
    ) {
      throw new Error("Stored Wallet movement has an invalid ledger shape");
    }
    return {
      id: record.id,
      reference: record.reference,
      walletId: debit.ledgerAccount.walletId,
      salaryAccountId: credit.ledgerAccount.salaryAccountId,
      amount: formatMinorUnits(credit.amount),
      currency: record.currency,
      status: "POSTED",
      settlement: "INTERNAL_LEDGER_ONLY",
      createdAt: record.createdAt,
      postedAt: record.postedAt,
    };
  }

  private toWallet(record: WalletRecord, balance: bigint): Wallet {
    return {
      id: record.id,
      userId: record.userId,
      name: record.name,
      category: record.category,
      targetAmount: record.targetAmount?.toFixed(2) ?? null,
      description: record.description,
      currency: record.currency,
      balance: formatMinorUnits(balance),
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  }
}
