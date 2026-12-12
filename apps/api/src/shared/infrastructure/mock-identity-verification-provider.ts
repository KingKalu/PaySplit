import { randomUUID } from "node:crypto";
import type {
  IIdentityVerificationProvider,
  IdentityVerificationInput,
  IdentityVerificationResult,
} from "../domain/identity-verification-provider.js";
import { IdentityVerificationWebhookError } from "../domain/identity-verification-provider.js";

export class MockIdentityVerificationProvider implements IIdentityVerificationProvider {
  readonly name = "mock";

  async verifyIdentity(
    _input: IdentityVerificationInput,
  ): Promise<IdentityVerificationResult> {
    return {
      status: "VERIFIED",
      providerReference: `mock-${randomUUID()}`,
    };
  }

  parseWebhook(_rawBody: Buffer, _signature: string | undefined): never {
    throw new IdentityVerificationWebhookError(
      501,
      "The mock KYC provider does not support webhooks",
    );
  }
}
