export type IdentityDocumentType = "BVN" | "NIN";
export type IdentityVerificationStatus = "PENDING" | "VERIFIED" | "FAILED";

export type IdentityVerificationInput = {
  method: IdentityDocumentType;
  identifier: string;
  selfieImage: string;
};

export type IdentityVerificationResult = {
  status: IdentityVerificationStatus;
  failureReason: string | null;
  providerReference: string | null;
};

export interface IIdentityVerificationProvider {
  readonly name: string;
  verifyIdentity(
    input: IdentityVerificationInput,
  ): Promise<IdentityVerificationResult>;
}

export class IdentityVerificationProviderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "IdentityVerificationProviderError";
  }
}
