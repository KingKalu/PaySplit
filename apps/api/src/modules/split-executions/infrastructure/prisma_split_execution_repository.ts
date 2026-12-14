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
import type { AllocationRule } from "../domain/policy.js";
import {
  calculateAllocationPlan,
  summarizeExecution,
} from "../domain/policy.js";
import type {
  SplitExecutionHistory,
  SplitExecutionRecord,
  SplitExecutionRepository,
} from "../domain/interfaces.js";

const executionSelect = {
  id: true,
  reference: true,
  trigger: true,
  currency: true,
  sourceAmount: true,
  availableAmount: true,
  remainingAmount: true,
  status: true,
  failureReason: true,
  createdAt: true,
  completedAt: true,
  allocations: {
    orderBy: [{ priority: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      destinationType: true,
      destinationName: true,
      bankCode: true,
      bankName: true,
      accountNumber: true,
      accountName: true,
      paymentNarration: true,
      providerTransferReference: true,
      providerTransferId: true,
      providerMode: true,
      ruleName: true,
      allocationMethod: true,
      allocationValue: true,
      priority: true,
      requestedAmount: true,
      actualAmount: true,
      providerFee: true,
      status: true,
      skipReason: true,
      failureReason: true,
      createdAt: true,
      completedAt: true,
    },
  },
} satisfies Prisma.SplitExecutionSelect;

type ExecutionRecord = Prisma.SplitExecutionGetPayload<{
  select: typeof executionSelect;
}>;

const mapExecution = (record: ExecutionRecord): SplitExecutionRecord => {
  const summary = summarizeExecution(
    record.sourceAmount,
    record.availableAmount,
    record.allocations.map(
      ({ destinationType, status, requestedAmount, actualAmount }) => ({
        destinationType,
        status,
        requestedAmount,
        actualAmount,
      }),
    ),
  );
  return {
    id: record.id,
    reference: record.reference,
    trigger: record.trigger,
    currency: record.currency,
    sourceAmount: formatMinorUnits(record.sourceAmount),
    availableAmount: formatMinorUnits(record.availableAmount),
    remainingAmount: formatMinorUnits(record.remainingAmount),
    walletAllocated: formatMinorUnits(summary.walletAllocated),
    beneficiaryTransferred: formatMinorUnits(summary.beneficiaryTransferred),
    pendingAmount: formatMinorUnits(summary.pendingAmount),
    failedAmount: formatMinorUnits(summary.failedAmount),
    skippedAmount: formatMinorUnits(summary.skippedAmount),
    failureReason: record.failureReason,
    status: record.status,
    createdAt: record.createdAt,
    completedAt: record.completedAt,
    allocations: record.allocations.map((allocation) => ({
      ...allocation,
      allocationValue: allocation.allocationValue.toString(),
      requestedAmount: formatMinorUnits(allocation.requestedAmount),
      actualAmount:
        allocation.actualAmount === null
          ? null
          : formatMinorUnits(allocation.actualAmount),
      providerFee: formatMinorUnits(allocation.providerFee),
    })),
  };
};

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

export class PrismaSplitExecutionRepository implements SplitExecutionRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async initializeAutomatic(
    salaryPaymentId: string,
  ): Promise<SplitExecutionRecord> {
    try {
      return await retrySerializationConflict(() =>
        this.prisma.$transaction(
          async (transaction) => {
            const existing = await transaction.splitExecution.findUnique({
              where: { salaryPaymentId },
              select: executionSelect,
            });
            if (existing) {
              return mapExecution(existing);
            }

            const payment = await transaction.salaryPayment.findUnique({
              where: { id: salaryPaymentId },
              select: {
                id: true,
                userId: true,
                salaryAccountId: true,
                amountPaid: true,
                currency: true,
                salaryAccount: {
                  select: {
                    provisioningStatus: true,
                    ledgerAccount: { select: { id: true, currency: true } },
                  },
                },
              },
            });
            if (!payment || !payment.salaryAccount.ledgerAccount) {
              throw new HttpError(
                409,
                "Confirmed salary account is unavailable",
              );
            }
            if (payment.salaryAccount.provisioningStatus !== "ACTIVE") {
              throw new HttpError(
                409,
                "Confirmed salary account is not active",
              );
            }
            if (
              payment.currency !== payment.salaryAccount.ledgerAccount.currency
            ) {
              throw new Error(
                "Salary payment currency does not match its ledger",
              );
            }

            await this.lockLedgerAccounts(transaction, [
              payment.salaryAccount.ledgerAccount.id,
            ]);
            const balance = await this.getAccountBalance(
              transaction,
              payment.salaryAccount.ledgerAccount.id,
            );
            const reserved = await this.getReservedAmount(
              transaction,
              payment.salaryAccountId,
            );
            const spendable = this.maxZero(balance - reserved);
            const availableAmount =
              spendable < payment.amountPaid ? spendable : payment.amountPaid;
            const isEligible = await this.isFinanciallyEligible(
              transaction,
              payment.userId,
            );
            const rules = isEligible
              ? await this.getActiveRules(transaction, payment.userId)
              : [];

            return mapExecution(
              await this.createExecution(transaction, {
                userId: payment.userId,
                salaryAccountId: payment.salaryAccountId,
                salaryPaymentId: payment.id,
                trigger: "AUTOMATIC",
                idempotencyKey: `salary:${payment.id}`,
                currency: payment.currency,
                sourceAmount: payment.amountPaid,
                availableAmount,
                rules,
                failureReason: isEligible
                  ? null
                  : "Email and verified KYC are required for automatic execution",
              }),
            );
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        ),
      );
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        const existing = await this.prisma.splitExecution.findUnique({
          where: { salaryPaymentId },
          select: executionSelect,
        });
        if (existing) {
          return mapExecution(existing);
        }
      }
      throw error;
    }
  }

  async initializeAutomaticForProviderTransaction(
    providerTransactionId: string,
  ): Promise<SplitExecutionRecord> {
    const payment = await this.prisma.salaryPayment.findUnique({
      where: { providerTransactionId },
      select: { id: true },
    });
    if (!payment) {
      throw new HttpError(404, "Confirmed salary payment not found");
    }
    return this.initializeAutomatic(payment.id);
  }

  async initializeManual(
    userId: string,
    idempotencyKey: string,
  ): Promise<SplitExecutionRecord> {
    try {
      return await retrySerializationConflict(() =>
        this.prisma.$transaction(
          async (transaction) => {
            const existing = await transaction.splitExecution.findUnique({
              where: { userId_idempotencyKey: { userId, idempotencyKey } },
              select: executionSelect,
            });
            if (existing) {
              return mapExecution(existing);
            }

            if (!(await this.isFinanciallyEligible(transaction, userId))) {
              throw new HttpError(
                403,
                "Email verification and verified KYC are required to run a split",
              );
            }

            const account = await transaction.salaryAccount.findFirst({
              where: { userId, provisioningStatus: "ACTIVE" },
              orderBy: [{ createdAt: "asc" }, { id: "asc" }],
              select: {
                id: true,
                provider: true,
                providerReference: true,
                providerAccountId: true,
                ledgerAccount: { select: { id: true, currency: true } },
              },
            });
            if (!account?.ledgerAccount) {
              throw new HttpError(409, "An active salary account is required");
            }

            await this.lockLedgerAccounts(transaction, [
              account.ledgerAccount.id,
            ]);
            const balance = await this.getAccountBalance(
              transaction,
              account.ledgerAccount.id,
            );
            const reserved = await this.getReservedAmount(
              transaction,
              account.id,
            );
            const availableAmount = this.maxZero(balance - reserved);
            const rules = await this.getActiveRules(transaction, userId);

            return mapExecution(
              await this.createExecution(transaction, {
                userId,
                salaryAccountId: account.id,
                salaryPaymentId: null,
                trigger: "MANUAL",
                idempotencyKey,
                currency: account.ledgerAccount.currency,
                sourceAmount: availableAmount,
                availableAmount,
                rules,
              }),
            );
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        ),
      );
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        const existing = await this.prisma.splitExecution.findUnique({
          where: { userId_idempotencyKey: { userId, idempotencyKey } },
          select: executionSelect,
        });
        if (existing) {
          return mapExecution(existing);
        }
      }
      throw error;
    }
  }

  async findHistory(
    userId: string,
    page: number,
    limit: number,
  ): Promise<SplitExecutionHistory> {
    const where = { userId };
    const skip = (page - 1) * limit;
    return this.prisma.$transaction(
      async (transaction) => {
        const [total, executions] = await Promise.all([
          transaction.splitExecution.count({ where }),
          transaction.splitExecution.findMany({
            where,
            select: executionSelect,
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            skip,
            take: limit,
          }),
        ]);
        return {
          executions: executions.map(mapExecution),
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async findById(
    userId: string,
    executionId: string,
  ): Promise<SplitExecutionRecord | null> {
    const execution = await this.prisma.splitExecution.findFirst({
      where: { id: executionId, userId },
      select: executionSelect,
    });
    return execution ? mapExecution(execution) : null;
  }

  async claimExecutions(limit: number): Promise<string[]> {
    return this.prisma.$transaction(async (transaction) => {
      const candidates = await transaction.splitExecution.findMany({
        where: {
          status: { in: ["QUEUED", "PROCESSING", "PENDING"] },
          OR: [
            { leaseExpiresAt: null },
            { leaseExpiresAt: { lte: new Date() } },
          ],
          allocations: {
            some: {
              status: "PENDING",
              OR: [
                { destinationType: "WALLET" },
                {
                  destinationType: "BENEFICIARY",
                  providerTransferId: null,
                },
              ],
            },
          },
        },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        take: limit,
        select: { id: true },
      });
      if (candidates.length === 0) {
        return [];
      }

      const ids: string[] = [];
      const leaseExpiresAt = new Date(Date.now() + 60_000);
      for (const candidate of candidates) {
        const claimed = await transaction.splitExecution.updateMany({
          where: {
            id: candidate.id,
            status: { in: ["QUEUED", "PROCESSING", "PENDING"] },
            OR: [
              { leaseExpiresAt: null },
              { leaseExpiresAt: { lte: new Date() } },
            ],
          },
          data: { status: "PROCESSING", leaseExpiresAt },
        });
        if (claimed.count === 1) {
          ids.push(candidate.id);
        }
      }
      return ids;
    });
  }

  async getForProcessing(
    executionId: string,
  ): Promise<SplitExecutionRecord | null> {
    const execution = await this.prisma.splitExecution.findUnique({
      where: { id: executionId },
      select: executionSelect,
    });
    return execution ? mapExecution(execution) : null;
  }

  async markWalletAllocationSucceeded(allocationId: string): Promise<void> {
    await this.prisma.$transaction(
      async (transaction) => {
        const allocation = await transaction.splitAllocation.findUnique({
          where: { id: allocationId },
          select: {
            id: true,
            executionId: true,
            requestedAmount: true,
            status: true,
            destinationType: true,
            walletId: true,
            execution: {
              select: {
                userId: true,
                currency: true,
                salaryAccountId: true,
                salaryAccount: {
                  select: { ledgerAccount: { select: { id: true } } },
                },
              },
            },
            wallet: {
              select: {
                id: true,
                name: true,
                currency: true,
                deletedAt: true,
                ledgerAccount: { select: { id: true } },
              },
            },
          },
        });
        if (!allocation || allocation.status !== "PENDING") {
          return;
        }
        if (allocation.destinationType !== "WALLET" || !allocation.wallet) {
          throw new Error("Wallet allocation destination is unavailable");
        }
        if (!allocation.execution.salaryAccount.ledgerAccount) {
          throw new Error("Salary account is missing its ledger account");
        }
        if (!allocation.wallet.ledgerAccount) {
          throw new Error("Wallet is missing its ledger account");
        }
        const sourceAccountId =
          allocation.execution.salaryAccount.ledgerAccount.id;
        const walletAccountId = allocation.wallet.ledgerAccount.id;
        await this.lockLedgerAccounts(transaction, [
          sourceAccountId,
          walletAccountId,
        ]);

        if (
          allocation.wallet.deletedAt !== null ||
          allocation.wallet.currency !== allocation.execution.currency
        ) {
          await transaction.splitAllocation.updateMany({
            where: { id: allocation.id, status: "PENDING" },
            data: {
              status: "FAILED",
              failureReason: "Wallet is inactive or its currency changed",
              completedAt: new Date(),
            },
          });
          await this.updateExecutionSummary(
            transaction,
            allocation.executionId,
          );
          return;
        }

        if (
          !(await this.isFinanciallyEligible(
            transaction,
            allocation.execution.userId,
          ))
        ) {
          await transaction.splitAllocation.updateMany({
            where: { id: allocation.id, status: "PENDING" },
            data: {
              status: "FAILED",
              failureReason:
                "Email verification and verified KYC are required for financial execution",
              completedAt: new Date(),
            },
          });
          await this.updateExecutionSummary(
            transaction,
            allocation.executionId,
          );
          return;
        }

        const balance = await this.getAccountBalance(
          transaction,
          sourceAccountId,
        );
        const otherReservations = await this.getReservedAmount(
          transaction,
          allocation.execution.salaryAccountId,
          allocation.id,
        );
        if (balance - otherReservations < allocation.requestedAmount) {
          await transaction.splitAllocation.updateMany({
            where: { id: allocation.id, status: "PENDING" },
            data: {
              status: "FAILED",
              failureReason: "Reserved salary funds are no longer available",
              completedAt: new Date(),
            },
          });
          await this.updateExecutionSummary(
            transaction,
            allocation.executionId,
          );
          return;
        }

        const ledgerTransaction = await transaction.ledgerTransaction.create({
          data: {
            userId: allocation.execution.userId,
            reference: generateTransactionReference(),
            type: LedgerTransactionType.WALLET_ALLOCATION,
            status: LedgerTransactionStatus.POSTED,
            currency: allocation.execution.currency,
            description: "Split execution Wallet allocation",
            postedAt: new Date(),
            entries: {
              create: [
                {
                  ledgerAccountId: sourceAccountId,
                  direction: LedgerEntryDirection.DEBIT,
                  amount: allocation.requestedAmount,
                },
                {
                  ledgerAccountId: walletAccountId,
                  direction: LedgerEntryDirection.CREDIT,
                  amount: allocation.requestedAmount,
                },
              ],
            },
          },
          select: { id: true },
        });
        const allocationUpdated = await transaction.splitAllocation.updateMany({
          where: { id: allocation.id, status: "PENDING" },
          data: {
            status: "SUCCEEDED",
            actualAmount: allocation.requestedAmount,
            ledgerTransactionId: ledgerTransaction.id,
            completedAt: new Date(),
          },
        });
        if (allocationUpdated.count !== 1) {
          throw new Error("Wallet allocation status changed before posting");
        }
        await this.updateExecutionSummary(transaction, allocation.executionId);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  async markBeneficiaryTransferStarted(
    allocationId: string,
    providerTransferId: string,
    providerReference: string,
    providerMode: "Test" | "Live",
  ): Promise<void> {
    await this.prisma.$transaction(async (transaction) => {
      await transaction.splitAllocation.updateMany({
        where: { id: allocationId, status: "PENDING" },
        data: {
          providerTransferId,
          providerTransferReference: providerReference,
          providerMode,
        },
      });
    });
  }

  async markBeneficiaryTransferSucceeded(
    allocationId: string,
    providerFee: bigint,
  ): Promise<void> {
    await this.prisma.$transaction(
      async (transaction) => {
        const allocation = await transaction.splitAllocation.findUnique({
          where: { id: allocationId },
          select: {
            id: true,
            executionId: true,
            requestedAmount: true,
            status: true,
            destinationType: true,
            execution: {
              select: {
                userId: true,
                currency: true,
                salaryAccountId: true,
                salaryAccount: {
                  select: { ledgerAccount: { select: { id: true } } },
                },
              },
            },
          },
        });
        if (!allocation || allocation.status !== "PENDING") {
          return;
        }
        if (allocation.destinationType !== "BENEFICIARY") {
          throw new Error("Beneficiary transfer destination is unavailable");
        }
        if (!allocation.execution.salaryAccount.ledgerAccount) {
          throw new Error("Salary account is missing its ledger account");
        }

        const salaryAccountId =
          allocation.execution.salaryAccount.ledgerAccount.id;
        await this.lockLedgerAccounts(transaction, [salaryAccountId]);

        const balance = await this.getAccountBalance(
          transaction,
          salaryAccountId,
        );
        const otherReservations = await this.getReservedAmount(
          transaction,
          allocation.execution.salaryAccountId,
          allocation.id,
        );
        if (balance - otherReservations < allocation.requestedAmount) {
          await transaction.splitAllocation.updateMany({
            where: { id: allocation.id, status: "PENDING" },
            data: {
              status: "FAILED",
              failureReason: "Reserved salary funds are no longer available",
              completedAt: new Date(),
            },
          });
          await this.updateExecutionSummary(
            transaction,
            allocation.executionId,
          );
          return;
        }

        const clearingAccount = await transaction.ledgerAccount.upsert({
          where: {
            systemCode: "provider-clearing:hepaid:NGN",
          },
          create: {
            systemCode: "provider-clearing:hepaid:NGN",
            type: LedgerAccountType.PROVIDER_CLEARING,
            currency: allocation.execution.currency,
          },
          update: {},
          select: { id: true },
        });
        await this.lockLedgerAccounts(transaction, [
          salaryAccountId,
          clearingAccount.id,
        ]);

        const ledgerTransaction =
          await transaction.ledgerTransaction.create({
            data: {
              userId: allocation.execution.userId,
              reference: generateTransactionReference(),
              type: LedgerTransactionType.BENEFICIARY_TRANSFER,
              status: LedgerTransactionStatus.POSTED,
              currency: allocation.execution.currency,
              description: "Split execution Beneficiary transfer",
              postedAt: new Date(),
              entries: {
                create: [
                  {
                    ledgerAccountId: salaryAccountId,
                    direction: LedgerEntryDirection.DEBIT,
                    amount: allocation.requestedAmount,
                  },
                  {
                    ledgerAccountId: clearingAccount.id,
                    direction: LedgerEntryDirection.CREDIT,
                    amount: allocation.requestedAmount,
                  },
                ],
              },
            },
            select: { id: true },
          });

        const updated = await transaction.splitAllocation.updateMany({
          where: { id: allocation.id, status: "PENDING" },
          data: {
            status: "SUCCEEDED",
            actualAmount: allocation.requestedAmount,
            providerFee,
            ledgerTransactionId: ledgerTransaction.id,
            completedAt: new Date(),
          },
        });
        if (updated.count !== 1) {
          throw new Error(
            "Beneficiary transfer status changed before posting",
          );
        }
        await this.updateExecutionSummary(transaction, allocation.executionId);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  async markBeneficiaryTransferFailed(
    allocationId: string,
    reason: string,
  ): Promise<void> {
    await this.prisma.$transaction(async (transaction) => {
      const allocation = await transaction.splitAllocation.findUnique({
        where: { id: allocationId },
        select: { executionId: true, status: true },
      });
      if (!allocation || allocation.status !== "PENDING") {
        return;
      }
      const updated = await transaction.splitAllocation.updateMany({
        where: { id: allocationId, status: "PENDING" },
        data: {
          status: "FAILED",
          failureReason: reason,
          completedAt: new Date(),
        },
      });
      if (updated.count === 1) {
        await this.updateExecutionSummary(transaction, allocation.executionId);
      }
    });
  }

  async markBeneficiaryTransferReversed(
    allocationId: string,
    reason: string,
  ): Promise<void> {
    await this.prisma.$transaction(async (transaction) => {
      const allocation = await transaction.splitAllocation.findUnique({
        where: { id: allocationId },
        select: { executionId: true, status: true },
      });
      if (!allocation || allocation.status !== "PENDING") {
        return;
      }
      const updated = await transaction.splitAllocation.updateMany({
        where: { id: allocationId, status: "PENDING" },
        data: {
          status: "REVERSED",
          failureReason: reason,
          completedAt: new Date(),
        },
      });
      if (updated.count === 1) {
        await this.updateExecutionSummary(transaction, allocation.executionId);
      }
    });
  }

  async skipBeneficiaryAllocation(
    allocationId: string,
    reason: string,
  ): Promise<void> {
    await this.prisma.$transaction(async (transaction) => {
      const allocation = await transaction.splitAllocation.findUnique({
        where: { id: allocationId },
        select: { executionId: true, destinationType: true, status: true },
      });
      if (
        !allocation ||
        allocation.status !== "PENDING" ||
        allocation.destinationType !== "BENEFICIARY"
      ) {
        return;
      }

      const skipped = await transaction.splitAllocation.updateMany({
        where: { id: allocationId, status: "PENDING" },
        data: {
          status: "SKIPPED",
          skipReason: reason,
          completedAt: new Date(),
        },
      });
      if (skipped.count === 1) {
        await this.updateExecutionSummary(transaction, allocation.executionId);
      }
    });
  }

  async refreshSummary(executionId: string): Promise<void> {
    await this.prisma.$transaction((transaction) =>
      this.updateExecutionSummary(transaction, executionId),
    );
  }

  private async createExecution(
    transaction: Prisma.TransactionClient,
    input: {
      userId: string;
      salaryAccountId: string;
      salaryPaymentId: string | null;
      trigger: "AUTOMATIC" | "MANUAL";
      idempotencyKey: string;
      currency: string;
      sourceAmount: bigint;
      availableAmount: bigint;
      rules: AllocationRule[];
      failureReason?: string | null;
    },
  ): Promise<ExecutionRecord> {
    const plan = calculateAllocationPlan(
      input.rules,
      input.sourceAmount,
      input.availableAmount,
      input.currency,
    );
    const reference = generateTransactionReference();
    const execution = await transaction.splitExecution.create({
      data: {
        userId: input.userId,
        salaryAccountId: input.salaryAccountId,
        salaryPaymentId: input.salaryPaymentId,
        trigger: input.trigger,
        idempotencyKey: input.idempotencyKey,
        reference,
        currency: input.currency,
        sourceAmount: input.sourceAmount,
        availableAmount: input.availableAmount,
        remainingAmount: input.availableAmount,
        status: input.failureReason
          ? "FAILED"
          : plan.some((allocation) => allocation.status === "PENDING")
            ? "QUEUED"
            : "SUCCEEDED",
        failureReason: input.failureReason ?? null,
        completedAt:
          input.failureReason ||
          !plan.some((allocation) => allocation.status === "PENDING")
            ? new Date()
            : null,
        allocations: {
          create: plan.map(
            ({
              rule,
              requestedAmount,
              availableAmount,
              status,
              skipReason,
            }) => ({
              splitRuleId: rule.id,
              walletId: rule.walletId,
              beneficiaryId: rule.beneficiaryId,
              destinationType: rule.destinationType,
              destinationName: rule.destination.name,
              bankCode: rule.destination.bankCode ?? null,
              bankName: rule.destination.bankName ?? null,
              accountNumber: rule.destination.accountNumber ?? null,
              accountName: rule.destination.accountName ?? null,
              paymentNarration: rule.destination.paymentNarration ?? null,
              ruleName: rule.name,
              allocationMethod: rule.allocationMethod,
              allocationValue: rule.allocationValue,
              priority: rule.priority,
              requestedAmount,
              availableAmount,
              status,
              skipReason,
              ...(rule.destinationType === "BENEFICIARY"
                ? { providerTransferReference: generateTransactionReference() }
                : {}),
            }),
          ),
        },
      },
      select: executionSelect,
    });
    return execution;
  }

  private async getActiveRules(
    transaction: Prisma.TransactionClient,
    userId: string,
  ): Promise<AllocationRule[]> {
    const rules = await transaction.splitRule.findMany({
      where: { userId, status: "ACTIVE" },
      include: {
        wallet: {
          select: {
            id: true,
            name: true,
            currency: true,
            deletedAt: true,
            ledgerAccount: { select: { id: true } },
          },
        },
        beneficiary: {
          select: {
            id: true,
            name: true,
            bankCode: true,
            bankName: true,
            accountNumber: true,
            accountName: true,
            paymentNarration: true,
            deletedAt: true,
          },
        },
      },
      orderBy: [{ priority: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    });

    return rules.map((rule) => {
      if (rule.destinationType === "WALLET") {
        if (!rule.wallet) {
          throw new Error(`Active split rule ${rule.id} has no Wallet`);
        }
        return {
          id: rule.id,
          name: rule.name,
          destinationType: rule.destinationType,
          walletId: rule.walletId,
          beneficiaryId: rule.beneficiaryId,
          allocationMethod: rule.allocationMethod,
          allocationValue: rule.allocationValue.toString(),
          priority: rule.priority,
          createdAt: rule.createdAt,
          destination: {
            id: rule.wallet.id,
            name: rule.wallet.name,
            currency: rule.wallet.currency,
            ledgerAccountId: rule.wallet.ledgerAccount?.id,
          },
        };
      }
      if (!rule.beneficiary) {
        throw new Error(`Active split rule ${rule.id} has no Beneficiary`);
      }
      return {
        id: rule.id,
        name: rule.name,
        destinationType: rule.destinationType,
        walletId: rule.walletId,
        beneficiaryId: rule.beneficiaryId,
        allocationMethod: rule.allocationMethod,
        allocationValue: rule.allocationValue.toString(),
        priority: rule.priority,
        createdAt: rule.createdAt,
        destination: {
          id: rule.beneficiary.id,
          name: rule.beneficiary.name,
          currency: "NGN",
          bankCode: rule.beneficiary.bankCode,
          bankName: rule.beneficiary.bankName,
          accountNumber: rule.beneficiary.accountNumber,
          accountName: rule.beneficiary.accountName,
          paymentNarration: rule.beneficiary.paymentNarration,
        },
      };
    });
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

  private async getAccountBalance(
    transaction: Prisma.TransactionClient,
    accountId: string,
  ): Promise<bigint> {
    const grouped = await transaction.ledgerEntry.groupBy({
      by: ["direction"],
      where: {
        ledgerAccountId: accountId,
        transaction: { is: { status: "POSTED" } },
      },
      _sum: { amount: true },
    });
    return calculateLedgerBalance(
      grouped.map((entry) => ({
        direction: entry.direction,
        amount: entry._sum.amount ?? 0n,
      })),
      "CREDIT",
    );
  }

  private async getReservedAmount(
    transaction: Prisma.TransactionClient,
    salaryAccountId: string,
    excludingAllocationId?: string,
  ): Promise<bigint> {
    const result = await transaction.splitAllocation.aggregate({
      where: {
        status: "PENDING",
        execution: { is: { salaryAccountId } },
        ...(excludingAllocationId
          ? { id: { not: excludingAllocationId } }
          : {}),
      },
      _sum: { requestedAmount: true },
    });
    return result._sum.requestedAmount ?? 0n;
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

  private async updateExecutionSummary(
    transaction: Prisma.TransactionClient,
    executionId: string,
  ): Promise<void> {
    const execution = await transaction.splitExecution.findUnique({
      where: { id: executionId },
      select: {
        sourceAmount: true,
        availableAmount: true,
        allocations: {
          select: {
            destinationType: true,
            status: true,
            requestedAmount: true,
            actualAmount: true,
          },
        },
      },
    });
    if (!execution) {
      throw new Error(`Split execution ${executionId} does not exist`);
    }
    const summary = summarizeExecution(
      execution.sourceAmount,
      execution.availableAmount,
      execution.allocations.map(
        ({ destinationType, status, requestedAmount, actualAmount }) => ({
          destinationType,
          status,
          requestedAmount,
          actualAmount,
        }),
      ),
    );
    const isPending = summary.status === "PENDING";
    await transaction.splitExecution.update({
      where: { id: executionId },
      data: {
        status: isPending ? "PENDING" : summary.status,
        remainingAmount: summary.remainingAmount,
        leaseExpiresAt: null,
        completedAt: isPending ? null : new Date(),
      },
    });
  }

  private maxZero(amount: bigint): bigint {
    return amount > 0n ? amount : 0n;
  }
}
