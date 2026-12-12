export type IdentityDocumentType = "BVN" | "NIN";
export type IdentityVerificationStatus = "PENDING" | "VERIFIED" | "FAILED";

export type IdentityVerificationInput = {
  method: IdentityDocumentType;
  identifier: string;
};

export type IdentityVerificationResult = {
  status: IdentityVerificationStatus;
  providerReference: string | null;
};

export type IdentityVerificationWebhookEvent = {
  providerReference: string;
  status: IdentityVerificationStatus;
  method?: IdentityDocumentType;
};

export interface IIdentityVerificationProvider {
  readonly name: string;
  verifyIdentity(
    input: IdentityVerificationInput,
  ): Promise<IdentityVerificationResult>;
  parseWebhook(
    rawBody: Buffer,
    signature: string | undefined,
  ): IdentityVerificationWebhookEvent;
}

export class IdentityVerificationProviderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "IdentityVerificationProviderError";
  }
}

export class IdentityVerificationWebhookError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "IdentityVerificationWebhookError";
  }
}
