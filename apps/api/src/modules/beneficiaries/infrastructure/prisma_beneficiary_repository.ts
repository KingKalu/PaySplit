import { Prisma, PrismaClient } from "../../../generated/prisma/client.js";
import type {
  Beneficiary,
  BeneficiaryRepository,
  CreateBeneficiary,
  UpdateBeneficiary,
} from "../domain/interfaces.js";

const beneficiarySelect = {
  id: true,
  userId: true,
  name: true,
  category: true,
  bankCode: true,
  bankName: true,
  accountNumber: true,
  accountName: true,
  paymentNarration: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.BeneficiarySelect;

type BeneficiaryRecord = Prisma.BeneficiaryGetPayload<{
  select: typeof beneficiarySelect;
}>;

export class PrismaBeneficiaryRepository implements BeneficiaryRepository {
  constructor(private readonly prisma: PrismaClient) {}

  create(userId: string, input: CreateBeneficiary): Promise<Beneficiary> {
    return this.prisma.beneficiary.create({
      data: {
        userId,
        name: input.name,
        category: input.category,
        bankCode: input.bankCode ?? null,
        bankName: input.bankName,
        accountNumber: input.accountNumber,
        accountName: input.accountName,
        paymentNarration: input.paymentNarration ?? null,
      },
      select: beneficiarySelect,
    });
  }

  findAllByUserId(userId: string): Promise<Beneficiary[]> {
    return this.prisma.beneficiary.findMany({
      where: { userId, deletedAt: null },
      select: beneficiarySelect,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    });
  }

  findById(
    userId: string,
    beneficiaryId: string,
  ): Promise<BeneficiaryRecord | null> {
    return this.prisma.beneficiary.findFirst({
      where: { id: beneficiaryId, userId, deletedAt: null },
      select: beneficiarySelect,
    });
  }

  updateById(
    userId: string,
    beneficiaryId: string,
    update: UpdateBeneficiary,
  ): Promise<BeneficiaryRecord | null> {
    return this.prisma.$transaction(
      async (transaction) => {
        const result = await transaction.beneficiary.updateMany({
          where: { id: beneficiaryId, userId, deletedAt: null },
          data: update,
        });
        if (result.count === 0) {
          return null;
        }

        return transaction.beneficiary.findFirst({
          where: { id: beneficiaryId, userId, deletedAt: null },
          select: beneficiarySelect,
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async softDeleteById(
    userId: string,
    beneficiaryId: string,
  ): Promise<boolean> {
    const result = await this.prisma.beneficiary.updateMany({
      where: { id: beneficiaryId, userId, deletedAt: null },
      data: { deletedAt: new Date() },
    });

    return result.count === 1;
  }
}
