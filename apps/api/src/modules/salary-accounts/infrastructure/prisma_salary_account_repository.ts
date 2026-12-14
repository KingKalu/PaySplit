import {
  LedgerAccountType,
  LedgerEntryDirection,
  LedgerTransactionStatus,
  LedgerTransactionType,
  Prisma,
} from "../../../generated/prisma/client.js";
import type { PrismaClient } from "../../../generated/prisma/client.js";
import { calculateLedgerBalance } from "../../../shared/domain/ledger-balance.js";
import { formatMinorUnits } from "../../../shared/domain/minor-units.js";
import { generateTransactionReference } from "../../../shared/domain/transaction-reference.js";
import type {
  CreateSalaryAccount,
  CreateSalaryAccountWebhookEvent,
  SalaryAccount,
  SalaryAccountWithBalance,
  SalaryAccountRepository,
  SalaryPaymentHistory,
} from "../domain/interfaces.js";

type StoredWebhookEvent = {
  providerEventId: string;
  eventType: string;
  mode: string;
  providerReference: string;
  providerAccountId: string;
  providerTransactionId: string;
  transactionReference: string;
  transactionStatus: string;
  amount: bigint;
  amountPaid: bigint;
  fee: bigint;
  currency: string;
  eventCreatedAt: Date;
  paidAt: Date | null;
};

const webhookEventMatches = (
  stored: StoredWebhookEvent,
  received: CreateSalaryAccountWebhookEvent,
): boolean =>
  stored.eventType === received.eventType &&
  stored.mode === received.mode &&
  stored.providerReference === received.providerReference &&
  stored.providerAccountId === received.providerAccountId &&
  stored.providerTransactionId === received.providerTransactionId &&
  stored.transactionReference === received.transactionReference &&
  stored.transactionStatus === received.transactionStatus &&
  stored.amount === received.amount &&
  stored.amountPaid === received.amountPaid &&
  stored.fee === received.fee &&
  stored.currency === received.currency &&
  stored.eventCreatedAt.getTime() === received.eventCreatedAt.getTime() &&
  stored.paidAt?.getTime() === received.paidAt?.getTime();

const paymentMatchesEvent = (
  payment: {
    provider: string;
    providerReference: string;
    providerAccountId: string;
    providerTransactionId: string;
    transactionReference: string;
    amount: bigint;
    amountPaid: bigint;
    fee: bigint;
    currency: string;
    mode: string;
  },
  event: CreateSalaryAccountWebhookEvent,
): boolean =>
  payment.provider === event.provider &&
  payment.providerReference === event.providerReference &&
  payment.providerAccountId === event.providerAccountId &&
  payment.providerTransactionId === event.providerTransactionId &&
  payment.transactionReference === event.transactionReference &&
  payment.amount === event.amount &&
  payment.amountPaid === event.amountPaid &&
  payment.fee === event.fee &&
  payment.currency === event.currency &&
  payment.mode === event.mode;

const salaryPaymentSelect = {
  id: true,
  userId: true,
  salaryAccountId: true,
  provider: true,
  mode: true,
  providerReference: true,
  providerAccountId: true,
  providerEventId: true,
  providerTransactionId: true,
  transactionReference: true,
  amount: true,
  amountPaid: true,
  fee: true,
  currency: true,
  paidAt: true,
  confirmedAt: true,
  createdAt: true,
} satisfies Prisma.SalaryPaymentSelect;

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
    const accountGroupByLedgerId = new Map<string, string>();
    const accountIds = accounts.map((account) => {
      if (!account.ledgerAccount) {
        throw new Error(`Salary account ${account.id} has no ledger account`);
      }
      accountGroupByLedgerId.set(
        account.ledgerAccount.id,
        JSON.stringify([
          account.provider,
          account.providerReference,
          account.providerAccountId,
        ]),
      );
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
    const entriesByProviderAccount = new Map<
      string,
      Array<{ direction: "DEBIT" | "CREDIT"; amount: bigint }>
    >();

    for (const entry of groupedEntries) {
      const groupKey = accountGroupByLedgerId.get(entry.ledgerAccountId);
      if (!groupKey) {
        throw new Error(
          `Ledger entries contain unknown salary account ${entry.ledgerAccountId}`,
        );
      }
      const entries = entriesByProviderAccount.get(groupKey) ?? [];
      entries.push({
        direction: entry.direction,
        amount: entry._sum.amount ?? 0n,
      });
      entriesByProviderAccount.set(groupKey, entries);
    }

    return accounts.map((account) => ({
      ...account,
      balance: formatMinorUnits(
        calculateLedgerBalance(
          entriesByProviderAccount.get(
            JSON.stringify([
              account.provider,
              account.providerReference,
              account.providerAccountId,
            ]),
          ) ?? [],
          "CREDIT",
        ),
      ),
    }));
  }

  async confirmIncomingPayment(
    event: CreateSalaryAccountWebhookEvent,
  ): Promise<boolean> {
    if (
      event.amount <= 0n ||
      event.amountPaid <= 0n ||
      event.fee < 0n ||
      !/^[A-Z]{3}$/.test(event.currency)
    ) {
      throw new Error("Salary payment contains invalid amount or currency");
    }

    return this.prisma.$transaction(async (transaction) => {
      const paymentWhere = {
        OR: [
          { providerEventId: event.providerEventId },
          { providerTransactionId: event.providerTransactionId },
        ],
      };
      const existingPayments = await transaction.salaryPayment.findMany({
        where: paymentWhere,
      });
      if (existingPayments.length > 0) {
        if (
          existingPayments.some(
            (payment) => !paymentMatchesEvent(payment, event),
          )
        ) {
          throw new Error("Salary payment idempotency key was reused");
        }
        return false;
      }

      const eventWhere = {
        OR: [
          { providerEventId: event.providerEventId },
          { providerTransactionId: event.providerTransactionId },
        ],
      };
      let existingEvents = await transaction.salaryAccountWebhookEvent.findMany(
        {
          where: eventWhere,
        },
      );

      if (existingEvents.length > 0) {
        if (
          existingEvents.some(
            (existingEvent) => !webhookEventMatches(existingEvent, event),
          )
        ) {
          throw new Error("Salary webhook event id was reused");
        }
      } else {
        const insertedEvent =
          await transaction.salaryAccountWebhookEvent.createMany({
            data: {
              providerEventId: event.providerEventId,
              eventType: event.eventType,
              mode: event.mode,
              providerReference: event.providerReference,
              providerAccountId: event.providerAccountId,
              providerTransactionId: event.providerTransactionId,
              transactionReference: event.transactionReference,
              transactionStatus: event.transactionStatus,
              amount: event.amount,
              amountPaid: event.amountPaid,
              fee: event.fee,
              currency: event.currency,
              eventCreatedAt: event.eventCreatedAt,
              paidAt: event.paidAt,
            },
            skipDuplicates: true,
          });
        if (insertedEvent.count === 0) {
          const concurrentPayments = await transaction.salaryPayment.findMany({
            where: paymentWhere,
          });
          if (concurrentPayments.length > 0) {
            if (
              concurrentPayments.some(
                (payment) => !paymentMatchesEvent(payment, event),
              )
            ) {
              throw new Error("Salary payment idempotency key was reused");
            }
            return false;
          }

          existingEvents = await transaction.salaryAccountWebhookEvent.findMany(
            {
              where: eventWhere,
            },
          );
          if (
            existingEvents.length === 0 ||
            existingEvents.some(
              (existingEvent) => !webhookEventMatches(existingEvent, event),
            )
          ) {
            throw new Error("Salary webhook event id was reused");
          }
        }
      }

      const accounts = await transaction.salaryAccount.findMany({
        where: {
          provider: event.provider,
          providerReference: event.providerReference,
          providerAccountId: event.providerAccountId,
        },
        select: {
          id: true,
          userId: true,
          provider: true,
          createdAt: true,
          ledgerAccount: {
            select: {
              id: true,
              userId: true,
              salaryAccountId: true,
              type: true,
              currency: true,
            },
          },
        },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      });
      const account = accounts[0];
      if (!account) {
        throw new Error("No salary account matches the provider event");
      }
      if (
        accounts.some((candidate) => candidate.userId !== account.userId) ||
        !account.ledgerAccount ||
        account.ledgerAccount.userId !== account.userId ||
        account.ledgerAccount.salaryAccountId !== account.id ||
        account.ledgerAccount.type !== LedgerAccountType.SALARY_ACCOUNT
      ) {
        throw new Error("Salary account ledger ownership is inconsistent");
      }
      if (account.ledgerAccount.currency !== event.currency) {
        throw new Error("Salary payment currency does not match the account");
      }

      const clearingAccount = await transaction.ledgerAccount.upsert({
        where: {
          systemCode: `provider-clearing:${account.provider}:${event.currency}`,
        },
        create: {
          systemCode: `provider-clearing:${account.provider}:${event.currency}`,
          type: LedgerAccountType.PROVIDER_CLEARING,
          currency: event.currency,
        },
        update: {},
        select: {
          id: true,
          userId: true,
          walletId: true,
          salaryAccountId: true,
          type: true,
          currency: true,
        },
      });
      if (
        clearingAccount.userId !== null ||
        clearingAccount.walletId !== null ||
        clearingAccount.salaryAccountId !== null ||
        clearingAccount.type !== LedgerAccountType.PROVIDER_CLEARING ||
        clearingAccount.currency !== event.currency
      ) {
        throw new Error("Provider clearing ledger account is inconsistent");
      }
      const ledgerTransaction = await transaction.ledgerTransaction.create({
        data: {
          userId: account.userId,
          reference: generateTransactionReference(),
          type: LedgerTransactionType.SALARY_RECEIPT,
          status: LedgerTransactionStatus.POSTED,
          currency: event.currency,
          description: "Confirmed salary payment",
          postedAt: new Date(),
          entries: {
            create: [
              {
                ledgerAccountId: clearingAccount.id,
                direction: LedgerEntryDirection.DEBIT,
                amount: event.amountPaid,
              },
              {
                ledgerAccountId: account.ledgerAccount.id,
                direction: LedgerEntryDirection.CREDIT,
                amount: event.amountPaid,
              },
            ],
          },
        },
        select: { id: true },
      });

      await transaction.salaryPayment.create({
        data: {
          userId: account.userId,
          salaryAccountId: account.id,
          ledgerTransactionId: ledgerTransaction.id,
          provider: event.provider,
          mode: event.mode,
          providerReference: event.providerReference,
          providerAccountId: event.providerAccountId,
          providerEventId: event.providerEventId,
          providerTransactionId: event.providerTransactionId,
          transactionReference: event.transactionReference,
          amount: event.amount,
          amountPaid: event.amountPaid,
          fee: event.fee,
          currency: event.currency,
          paidAt: event.paidAt,
          confirmedAt: event.eventCreatedAt,
        },
      });

      return true;
    });
  }

  findPaymentsByUserId(
    userId: string,
    page: number,
    limit: number,
  ): Promise<SalaryPaymentHistory> {
    const where = { userId };
    const skip = (page - 1) * limit;

    return this.prisma.$transaction(async (transaction) => {
      const [total, payments] = await Promise.all([
        transaction.salaryPayment.count({ where }),
        transaction.salaryPayment.findMany({
          where,
          select: salaryPaymentSelect,
          orderBy: [{ confirmedAt: "desc" }, { id: "desc" }],
          skip,
          take: limit,
        }),
      ]);

      return {
        payments,
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      };
    });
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
