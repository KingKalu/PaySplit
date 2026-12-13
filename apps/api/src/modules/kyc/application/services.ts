import type {
  IIdentityVerificationProvider,
  IdentityVerificationInput,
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
    input: IdentityVerificationInput,
  ): Promise<KycVerification> {
    const result = await this.provider.verifyIdentity(input);
    const identifier =
      "identifier" in input
        ? input.identifier
        : result.verifiedIdentifier ?? null;
    const identifierFingerprint =
      result.status === "VERIFIED" && identifier
        ? createKycIdentifierFingerprint(
            input.method,
            identifier,
            this.identifierFingerprintSecret,
          )
        : null;

    return this.repository.create({
      userId,
      method: input.method,
      status: result.status,
      failureReason: result.failureReason,
      provider: this.provider.name,
      providerReference: result.providerReference,
      identifierLast4: identifier?.slice(-4) ?? null,
      identifierFingerprint,
      verifiedAt: result.status === "VERIFIED" ? new Date() : null,
    });
  }

  getLatestStatus(userId: string): Promise<KycVerification | null> {
    return this.repository.findLatestByUserId(userId);
  }
}
