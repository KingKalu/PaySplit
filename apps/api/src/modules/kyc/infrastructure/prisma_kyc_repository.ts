import type { PrismaClient } from "../../../generated/prisma/client.js";
import type {
  CreateKycVerification,
  KycRepository,
  KycVerification,
} from "../domain/interfaces.js";

export class PrismaKycRepository implements KycRepository {
  constructor(private readonly prisma: PrismaClient) {}

  create(verification: CreateKycVerification): Promise<KycVerification> {
    return this.prisma.kycVerification.create({
      data: verification,
    });
  }

  findLatestByUserId(userId: string): Promise<KycVerification | null> {
    return this.prisma.kycVerification.findFirst({
      where: { userId },
      orderBy: { createdAt: "desc" },
    });
  }
}
