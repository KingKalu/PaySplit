import type { Prisma, PrismaClient } from "../../../generated/prisma/client.js";
import { formatMinorUnits } from "../../../shared/domain/minor-units.js";
import type {
  ChangeSplitRuleStatusResult,
  CreateSplitRule,
  CreateSplitRuleResult,
  SplitRule,
  SplitRuleDestinationType,
  SplitRuleListItem,
  SplitRuleRepository,
  SplitRuleStatus,
  UpdateSplitRule,
  UpdateSplitRuleResult,
} from "../domain/interfaces.js";

type SplitRuleRecord = Prisma.SplitRuleGetPayload<{}>;

const isUniqueConstraintError = (error: unknown): error is { code: "P2002" } =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === "P2002";

const toSplitRule = (rule: SplitRuleRecord): SplitRule => ({
  ...rule,
  allocationValue: rule.allocationValue.toString(),
});

export class PrismaSplitRuleRepository implements SplitRuleRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(
    userId: string,
    input: CreateSplitRule,
  ): Promise<CreateSplitRuleResult> {
    try {
      return await this.prisma.$transaction(async (transaction) => {
        const destinationExists =
          input.destinationType === "WALLET"
            ? await transaction.wallet.findFirst({
                where: {
                  id: input.walletId,
                  userId,
                  deletedAt: null,
                },
                select: { id: true },
              })
            : await transaction.beneficiary.findFirst({
                where: {
                  id: input.beneficiaryId,
                  userId,
                  deletedAt: null,
                },
                select: { id: true },
              });

        if (!destinationExists) {
          return { kind: "DESTINATION_NOT_FOUND" };
        }

        const existingRule =
          input.destinationType === "WALLET"
            ? await transaction.splitRule.findUnique({
                where: { walletId: input.walletId },
                select: { id: true },
              })
            : await transaction.splitRule.findUnique({
                where: { beneficiaryId: input.beneficiaryId },
                select: { id: true },
              });

        if (existingRule) {
          return { kind: "DESTINATION_CONFLICT" };
        }

        const rule = await transaction.splitRule.create({
          data: {
            userId,
            name: input.name,
            destinationType: input.destinationType,
            walletId: input.walletId ?? null,
            beneficiaryId: input.beneficiaryId ?? null,
            allocationMethod: input.allocationMethod,
            allocationValue: input.allocationValue,
            priority: input.priority,
            status: "DRAFT",
          },
        });

        return { kind: "CREATED", rule: toSplitRule(rule) };
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        return { kind: "DESTINATION_CONFLICT" };
      }

      throw error;
    }
  }

  async findAllByUserId(userId: string): Promise<SplitRuleListItem[]> {
    const now = new Date();
    const monthStart = new Date(now);
    monthStart.setUTCDate(1);
    monthStart.setUTCHours(0, 0, 0, 0);

    return this.prisma.$transaction(async (transaction) => {
      const [rules, allocations] = await Promise.all([
        transaction.splitRule.findMany({
          where: { userId },
          orderBy: [{ priority: "asc" }, { createdAt: "asc" }, { id: "asc" }],
        }),
        transaction.splitAllocation.groupBy({
          by: ["splitRuleId"],
          where: {
            splitRuleId: { not: null },
            status: "SUCCEEDED",
            actualAmount: { not: null },
            execution: { is: { userId } },
            ledgerTransaction: {
              is: {
                status: "POSTED",
                postedAt: { gte: monthStart, lte: now },
              },
            },
          },
          _sum: { actualAmount: true },
        }),
      ]);
      const monthlyTotals = new Map(
        allocations.map(({ splitRuleId, _sum }) => [
          splitRuleId,
          _sum.actualAmount ?? 0n,
        ]),
      );

      return rules.map((rule) => ({
        ...toSplitRule(rule),
        allocatedThisMonth: formatMinorUnits(
          monthlyTotals.get(rule.id) ?? 0n,
        ),
      }));
    });
  }

  async findById(userId: string, ruleId: string): Promise<SplitRule | null> {
    const rule = await this.prisma.splitRule.findFirst({
      where: { id: ruleId, userId },
    });

    return rule ? toSplitRule(rule) : null;
  }

  async findByDestination(
    userId: string,
    destinationType: SplitRuleDestinationType,
    destinationId: string,
  ): Promise<SplitRule | null> {
    const destinationExists =
      destinationType === "WALLET"
        ? await this.prisma.wallet.findFirst({
            where: { id: destinationId, userId, deletedAt: null },
            select: { id: true },
          })
        : await this.prisma.beneficiary.findFirst({
            where: { id: destinationId, userId, deletedAt: null },
            select: { id: true },
          });

    if (!destinationExists) {
      return null;
    }

    const rule = await this.prisma.splitRule.findFirst({
      where: {
        userId,
        ...(destinationType === "WALLET"
          ? { walletId: destinationId }
          : { beneficiaryId: destinationId }),
      },
    });

    return rule ? toSplitRule(rule) : null;
  }

  async updateById(
    userId: string,
    ruleId: string,
    input: UpdateSplitRule,
  ): Promise<UpdateSplitRuleResult> {
    try {
      return await this.prisma.$transaction(async (transaction) => {
        const currentRule = await transaction.splitRule.findFirst({
          where: { id: ruleId, userId },
          select: { id: true },
        });
        if (!currentRule) {
          return { kind: "NOT_FOUND" };
        }

        const data: Prisma.SplitRuleUncheckedUpdateManyInput = {};
        if (input.name !== undefined) data.name = input.name;
        if (input.allocationMethod !== undefined) {
          data.allocationMethod = input.allocationMethod;
        }
        if (input.allocationValue !== undefined) {
          data.allocationValue = input.allocationValue;
        }
        if (input.priority !== undefined) data.priority = input.priority;

        if (input.destinationType !== undefined) {
          const destinationId =
            input.destinationType === "WALLET"
              ? input.walletId
              : input.beneficiaryId;
          if (!destinationId) {
            return { kind: "DESTINATION_NOT_FOUND" };
          }

          const destinationExists =
            input.destinationType === "WALLET"
              ? await transaction.wallet.findFirst({
                  where: { id: destinationId, userId, deletedAt: null },
                  select: { id: true },
                })
              : await transaction.beneficiary.findFirst({
                  where: { id: destinationId, userId, deletedAt: null },
                  select: { id: true },
                });
          if (!destinationExists) {
            return { kind: "DESTINATION_NOT_FOUND" };
          }

          const existingRule =
            input.destinationType === "WALLET"
              ? await transaction.splitRule.findUnique({
                  where: { walletId: destinationId },
                  select: { id: true },
                })
              : await transaction.splitRule.findUnique({
                  where: { beneficiaryId: destinationId },
                  select: { id: true },
                });
          if (existingRule && existingRule.id !== currentRule.id) {
            return { kind: "DESTINATION_CONFLICT" };
          }

          data.destinationType = input.destinationType;
          data.walletId =
            input.destinationType === "WALLET" ? destinationId : null;
          data.beneficiaryId =
            input.destinationType === "BENEFICIARY" ? destinationId : null;
        }

        const result = await transaction.splitRule.updateMany({
          where: { id: ruleId, userId },
          data,
        });
        if (result.count !== 1) {
          return { kind: "NOT_FOUND" };
        }

        const updatedRule = await transaction.splitRule.findFirst({
          where: { id: ruleId, userId },
        });
        return updatedRule
          ? { kind: "UPDATED", rule: toSplitRule(updatedRule) }
          : { kind: "NOT_FOUND" };
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        return { kind: "DESTINATION_CONFLICT" };
      }

      throw error;
    }
  }

  changeStatus(
    userId: string,
    ruleId: string,
    expectedStatus: SplitRuleStatus,
    targetStatus: SplitRuleStatus,
  ): Promise<ChangeSplitRuleStatusResult> {
    return this.prisma.$transaction(async (transaction) => {
      const currentRule = await transaction.splitRule.findFirst({
        where: { id: ruleId, userId },
      });
      if (!currentRule) {
        return { kind: "NOT_FOUND" };
      }
      if (currentRule.status === targetStatus) {
        return { kind: "UPDATED", rule: toSplitRule(currentRule) };
      }
      if (currentRule.status !== expectedStatus) {
        return { kind: "STATUS_CONFLICT" };
      }

      const result = await transaction.splitRule.updateMany({
        where: { id: ruleId, userId, status: expectedStatus },
        data: { status: targetStatus },
      });
      const updatedRule = await transaction.splitRule.findFirst({
        where: { id: ruleId, userId },
      });
      if (!updatedRule) {
        return { kind: "NOT_FOUND" };
      }
      if (result.count !== 1 && updatedRule.status !== targetStatus) {
        return { kind: "STATUS_CONFLICT" };
      }

      return { kind: "UPDATED", rule: toSplitRule(updatedRule) };
    });
  }

  async deleteById(userId: string, ruleId: string): Promise<boolean> {
    const result = await this.prisma.splitRule.deleteMany({
      where: { id: ruleId, userId },
    });

    return result.count === 1;
  }
}
