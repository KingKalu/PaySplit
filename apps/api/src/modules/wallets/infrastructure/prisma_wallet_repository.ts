import {
  LedgerEntryDirection,
  LedgerAccountType,
  LedgerTransactionStatus,
  LedgerTransactionType,
  Prisma,
  PrismaClient,
} from "../../../generated/prisma/client.js";
import { calculateLedgerBalance } from "../../../shared/domain/ledger-balance.js";
import { formatMinorUnits } from "../../../shared/domain/minor-units.js";
import { getWalletDeletionResult } from "../domain/policy.js";
import type {
  CreateWallet,
  UpdateWallet,
  Wallet,
  WalletDetails,
  WalletDeletionResult,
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
