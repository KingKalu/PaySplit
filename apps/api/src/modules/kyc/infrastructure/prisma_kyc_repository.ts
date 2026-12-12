import type { PrismaClient } from "../../../generated/prisma/client.js";
import type {
  IdentityDocumentType,
  IdentityVerificationStatus,
} from "../../../shared/domain/identity-verification-provider.js";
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

  async updateStatusByProviderReference(input: {
    provider: string;
    providerReference: string;
    status: IdentityVerificationStatus;
    method?: IdentityDocumentType;
  }): Promise<boolean> {
    const verification = await this.prisma.kycVerification.findFirst({
      where: {
        provider: input.provider,
        providerReference: input.providerReference,
        ...(input.method ? { method: input.method } : {}),
      },
      orderBy: { createdAt: "desc" },
    });

    if (!verification) {
      return false;
    }

    if (verification.status === "PENDING") {
      await this.prisma.kycVerification.update({
        where: { id: verification.id },
        data: {
          status: input.status,
          verifiedAt: input.status === "VERIFIED" ? new Date() : null,
        },
      });
    }

    return true;
  }
}
