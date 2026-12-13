import type { PrismaClient } from "../../../generated/prisma/client.js";
import type {
  CreateSplitRule,
  CreateSplitRuleResult,
  SplitRule,
  SplitRuleRepository,
} from "../domain/interfaces.js";

const isUniqueConstraintError = (
  error: unknown,
): error is { code: "P2002" } =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === "P2002";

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

        return {
          kind: "CREATED",
          rule: {
            ...rule,
            allocationValue: rule.allocationValue.toString(),
          },
        };
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        return { kind: "DESTINATION_CONFLICT" };
      }

      throw error;
    }
  }

  async findAllByUserId(userId: string): Promise<SplitRule[]> {
    const rules = await this.prisma.splitRule.findMany({
      where: { userId },
      orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
    });

    return rules.map((rule) => ({
      ...rule,
      allocationValue: rule.allocationValue.toString(),
    }));
  }
}
