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
}
