import type {
  IIdentityVerificationProvider,
  IdentityDocumentType,
} from "../../../shared/domain/identity-verification-provider.js";
import { createKycIdentifierFingerprint } from "../../../shared/infrastructure/kyc-identifier-fingerprint.js";
import type { KycRepository, KycVerification } from "../domain/interfaces.js";

export class KycService {
  constructor(
    private readonly provider: IIdentityVerificationProvider,
    private readonly repository: KycRepository,
    private readonly identifierFingerprintSecret: string | undefined,
  ) {}

  async submitIdentity(
    userId: string,
    method: IdentityDocumentType,
    identifier: string,
    selfieImage: string,
  ): Promise<KycVerification> {
    const identifierFingerprint = createKycIdentifierFingerprint(
      method,
      identifier,
      this.identifierFingerprintSecret,
    );
    const result = await this.provider.verifyIdentity({
      method,
      identifier,
      selfieImage,
    });

    return this.repository.create({
      userId,
      method,
      status: result.status,
      failureReason: result.failureReason,
      provider: this.provider.name,
      providerReference: result.providerReference,
      identifierLast4: identifier.slice(-4),
      identifierFingerprint:
        result.status === "VERIFIED" ? identifierFingerprint : null,
      verifiedAt: result.status === "VERIFIED" ? new Date() : null,
    });
  }

  getLatestStatus(userId: string): Promise<KycVerification | null> {
    return this.repository.findLatestByUserId(userId);
  }
}
