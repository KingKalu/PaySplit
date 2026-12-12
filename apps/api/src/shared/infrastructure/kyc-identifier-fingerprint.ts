import { createHmac } from "node:crypto";
import type { IdentityDocumentType } from "../domain/identity-verification-provider.js";

export const createKycIdentifierFingerprint = (
  method: IdentityDocumentType,
  identifier: string,
  secret: string | undefined,
): string => {
  if (!secret || secret.length < 32) {
    throw new Error(
      "KYC_IDENTIFIER_HMAC_SECRET must contain at least 32 characters",
    );
  }

  return createHmac("sha256", secret)
    .update(`paysplit:kyc-identity:${method}:${identifier}`)
    .digest("hex");
};
