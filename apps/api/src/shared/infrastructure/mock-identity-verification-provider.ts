import { randomUUID } from "node:crypto";
import type {
  IIdentityVerificationProvider,
  IdentityVerificationInput,
  IdentityVerificationResult,
} from "../domain/identity-verification-provider.js";

export class MockIdentityVerificationProvider implements IIdentityVerificationProvider {
  readonly name = "mock";

  async verifyIdentity(
    _input: IdentityVerificationInput,
  ): Promise<IdentityVerificationResult> {
    return {
      status: "VERIFIED",
      failureReason: null,
      providerReference: `mock-${randomUUID()}`,
    };
  }
}
