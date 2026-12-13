export type IdentityDocumentType =
  | "BVN"
  | "NIN"
  | "PASSPORT"
  | "DRIVING_LICENSE";
export type IdentityVerificationStatus = "PENDING" | "VERIFIED" | "FAILED";

export type IdentityVerificationInput =
  | {
      method: "BVN" | "NIN";
      identifier: string;
      selfieImage: string;
    }
  | {
      method: "PASSPORT" | "DRIVING_LICENSE";
      documentImage: string;
      selfieImage: string;
    };

export type IdentityVerificationResult = {
  status: IdentityVerificationStatus;
  failureReason: string | null;
  providerReference: string | null;
  verifiedIdentifier?: string | null;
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
