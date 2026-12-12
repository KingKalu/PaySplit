import type { IIdentityVerificationProvider } from "../../../shared/domain/identity-verification-provider.js";
import type { IdentityDocumentType } from "../../../shared/domain/identity-verification-provider.js";
import type { KycRepository, KycVerification } from "../domain/interfaces.js";

export class KycService {
  constructor(
    private readonly provider: IIdentityVerificationProvider,
    private readonly repository: KycRepository,
  ) {}

  async submitIdentity(
    userId: string,
    method: IdentityDocumentType,
    identifier: string,
  ): Promise<KycVerification> {
    const result = await this.provider.verifyIdentity({ method, identifier });

    return this.repository.create({
      userId,
      method,
      status: result.status,
      provider: this.provider.name,
      providerReference: result.providerReference,
      identifierLast4: identifier.slice(-4),
      verifiedAt: result.status === "VERIFIED" ? new Date() : null,
    });
  }
}
