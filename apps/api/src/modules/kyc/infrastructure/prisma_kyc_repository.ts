import type { PrismaClient } from "../../../generated/prisma/client.js";
import type {
  CreateKycVerification,
  CreateSalaryAccountIdentityVerification,
  KycRepository,
  SalaryAccountIdentityVerification,
  KycVerification,
} from "../domain/interfaces.js";

export class PrismaKycRepository implements KycRepository {
  constructor(private readonly prisma: PrismaClient) {}

  create(verification: CreateKycVerification): Promise<KycVerification> {
    return this.prisma.kycVerification.create({
      data: verification,
    });
  }

  createSalaryAccountIdentityVerification(
    verification: CreateSalaryAccountIdentityVerification,
  ): Promise<SalaryAccountIdentityVerification> {
    return this.prisma.salaryAccountIdentityVerification.create({
      data: verification,
    });
  }

  findLatestByUserId(userId: string): Promise<KycVerification | null> {
    return this.prisma.kycVerification.findFirst({
      where: { userId },
      orderBy: { createdAt: "desc" },
    });
  }

  findLatestSalaryAccountIdentityVerificationByUserId(
    userId: string,
  ): Promise<SalaryAccountIdentityVerification | null> {
    return this.prisma.salaryAccountIdentityVerification.findFirst({
      where: { userId },
      orderBy: { createdAt: "desc" },
    });
  }
}
