import {
  LedgerTransactionStatus,
  Prisma,
  PrismaClient,
} from "../../../generated/prisma/client.js";
import type {
  LedgerTransactionDraft,
  LedgerTransactionRecord,
  LedgerRepository,
} from "../domain/interfaces.js";
import {
  validateLedgerCurrency,
  validateLedgerEntries,
  validateLedgerAccountOwnership,
  validateLedgerWalletIsActive,
  validatePendingLedgerTransactionCanPost,
} from "../domain/policy.js";

const transactionSelect = {
  id: true,
  userId: true,
  reference: true,
  type: true,
  status: true,
  currency: true,
  description: true,
  reversalOfId: true,
  beneficiaryId: true,
  createdAt: true,
  updatedAt: true,
  postedAt: true,
} satisfies Prisma.LedgerTransactionSelect;

type TransactionRecord = Prisma.LedgerTransactionGetPayload<{
  select: typeof transactionSelect;
}>;

export class PrismaLedgerRepository implements LedgerRepository {
  constructor(private readonly prisma: PrismaClient) {}

  create(
    transaction: LedgerTransactionDraft,
  ): Promise<LedgerTransactionRecord> {
    return this.prisma.$transaction(
      async (client) => {
        await this.validateAccounts(client, transaction);
        const record = await client.ledgerTransaction.create({
          data: {
            userId: transaction.userId,
            reference: transaction.reference,
            type: transaction.type,
            status: transaction.status,
            currency: transaction.currency,
            description: transaction.description ?? null,
            reversalOfId: transaction.reversalOfId ?? null,
            beneficiaryId: transaction.beneficiaryId ?? null,
            postedAt:
              transaction.status === LedgerTransactionStatus.POSTED
                ? new Date()
                : null,
            entries: {
              create: transaction.entries.map((entry) => ({
                ledgerAccountId: entry.accountId,
                direction: entry.direction,
                amount: entry.amount,
              })),
            },
          },
          select: transactionSelect,
        });

        return this.toRecord(record);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  async postPendingTransaction(
    reference: string,
  ): Promise<LedgerTransactionRecord | null> {
    return this.prisma.$transaction(
      async (client) => {
        const record = await client.ledgerTransaction.findUnique({
          where: { reference },
          include: { entries: true },
        });
        if (!record) {
          return null;
        }
        validatePendingLedgerTransactionCanPost(record.status);
        validateLedgerEntries(
          record.entries.map((entry) => ({
            accountId: entry.ledgerAccountId,
            direction: entry.direction,
            amount: entry.amount,
          })),
        );

        const result = await client.ledgerTransaction.updateMany({
          where: { id: record.id, status: LedgerTransactionStatus.PENDING },
          data: {
            status: LedgerTransactionStatus.POSTED,
            postedAt: new Date(),
          },
        });
        if (result.count !== 1) {
          throw new Error("Ledger transaction status changed before posting");
        }

        const postedRecord = await client.ledgerTransaction.findUniqueOrThrow({
          where: { id: record.id },
          select: transactionSelect,
        });

        return this.toRecord(postedRecord);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  private async validateAccounts(
    client: Prisma.TransactionClient,
    transaction: LedgerTransactionDraft,
  ): Promise<void> {
    if (transaction.beneficiaryId) {
      const beneficiary = await client.beneficiary.findFirst({
        where: {
          id: transaction.beneficiaryId,
          userId: transaction.userId,
          deletedAt: null,
        },
        select: { id: true },
      });
      if (!beneficiary) {
        throw new Error(
          "Ledger transaction references an unknown or unauthorized Beneficiary",
        );
      }
    }

    if (transaction.entries.length > 0) {
      const accountIds = transaction.entries.map((entry) => entry.accountId);
      const accounts = await client.ledgerAccount.findMany({
        where: { id: { in: accountIds } },
        select: {
          id: true,
          userId: true,
          type: true,
          currency: true,
          wallet: { select: { userId: true, deletedAt: true } },
          salaryAccount: { select: { userId: true } },
        },
      });
      if (accounts.length !== accountIds.length) {
        throw new Error("Ledger transaction references an unknown account");
      }
      validateLedgerCurrency(
        transaction.currency,
        accounts.map((account) => account.currency),
      );
      validateLedgerAccountOwnership(transaction.userId, accounts);
      accounts.forEach((account) =>
        validateLedgerWalletIsActive(account.wallet),
      );
    }
  }

  private toRecord(record: TransactionRecord): LedgerTransactionRecord {
    return {
      id: record.id,
      userId: record.userId,
      reference: record.reference,
      type: record.type,
      status: record.status,
      currency: record.currency,
      description: record.description,
      reversalOfId: record.reversalOfId,
      beneficiaryId: record.beneficiaryId,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      postedAt: record.postedAt,
    };
  }
}
