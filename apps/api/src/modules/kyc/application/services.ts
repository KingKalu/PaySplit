import type {
  IIdentityVerificationProvider,
  IdentityVerificationInput,
} from "../../../shared/domain/identity-verification-provider.js";
import {
  PaymentProviderError,
  type VirtualAccountProvisioningStatus,
} from "../../../shared/domain/payment-provider.js";
import { createKycIdentifierFingerprint } from "../../../shared/infrastructure/kyc-identifier-fingerprint.js";
import { HttpError } from "../../../core/http/error-handler.js";
import type {
  KycRepository,
  KycVerification,
  SalaryAccountIdentityVerification,
} from "../domain/interfaces.js";

type KycUser = {
  id: string;
  email: string;
  name: string;
  emailVerified: boolean;
};

type SalaryAccountProvisioner = {
  provisionForUser(
    user: Pick<KycUser, "id" | "email" | "name">,
    method: "BVN" | "NIN",
    identifier: string,
    requestId?: string,
  ): Promise<{
    accounts: Array<{ provisioningStatus: VirtualAccountProvisioningStatus }>;
  }>;
  provisionForVerifiedIdentity(
    user: Pick<KycUser, "id" | "email" | "name">,
    method: "BVN" | "NIN",
    identifier: string,
    verification: SalaryAccountIdentityVerification,
    requestId?: string,
  ): Promise<{
    accounts: Array<{ provisioningStatus: VirtualAccountProvisioningStatus }>;
  }>;
};

export type SalaryAccountProvisioningStatus =
  | "NOT_STARTED"
  | "ACTIVE"
  | "PENDING"
  | "FAILED"
  | "BVN_NIN_REQUIRED"
  | "EMAIL_VERIFICATION_REQUIRED";

export type KycSubmissionResult = {
  verification: KycVerification;
  salaryAccountProvisioningStatus: SalaryAccountProvisioningStatus;
  provisioningProviderError?: PaymentProviderError;
};

export type SupplementaryIdentitySubmissionResult = {
  verification: SalaryAccountIdentityVerification;
  salaryAccountProvisioningStatus: SalaryAccountProvisioningStatus;
  provisioningProviderError?: PaymentProviderError;
};

export class KycService {
  constructor(
    private readonly provider: IIdentityVerificationProvider,
    private readonly repository: KycRepository,
    private readonly identifierFingerprintSecret: string | undefined,
    private readonly salaryAccountProvisioner: SalaryAccountProvisioner,
  ) {}

  async submitIdentity(
    user: KycUser,
    input: IdentityVerificationInput,
  ): Promise<KycSubmissionResult> {
    const result = await this.provider.verifyIdentity(input);
    const identifier =
      "identifier" in input
        ? input.identifier
        : (result.verifiedIdentifier ?? null);
    const identifierFingerprint =
      result.status === "VERIFIED" && identifier
        ? createKycIdentifierFingerprint(
            input.method,
            identifier,
            this.identifierFingerprintSecret,
          )
        : null;

    const verification = await this.repository.create({
      userId: user.id,
      method: input.method,
      status: result.status,
      failureReason: result.failureReason,
      provider: this.provider.name,
      providerReference: result.providerReference,
      identifierLast4: identifier?.slice(-4) ?? null,
      identifierFingerprint,
      verifiedAt: result.status === "VERIFIED" ? new Date() : null,
    });

    if (verification.status !== "VERIFIED") {
      return {
        verification,
        salaryAccountProvisioningStatus: "NOT_STARTED",
      };
    }

    if (!user.emailVerified) {
      return {
        verification,
        salaryAccountProvisioningStatus: "EMAIL_VERIFICATION_REQUIRED",
      };
    }

    if (
      !("identifier" in input) ||
      (input.method !== "BVN" && input.method !== "NIN")
    ) {
      return {
        verification,
        salaryAccountProvisioningStatus: "BVN_NIN_REQUIRED",
      };
    }

    try {
      const provisioning = await this.salaryAccountProvisioner.provisionForUser(
        user,
        input.method,
        input.identifier,
        verification.id,
      );
      const statuses = provisioning.accounts.map(
        (account) => account.provisioningStatus,
      );
      const salaryAccountProvisioningStatus =
        statuses.length > 0 && statuses.every((status) => status === "ACTIVE")
          ? "ACTIVE"
          : statuses.some((status) => status === "PENDING")
            ? "PENDING"
            : "FAILED";

      return { verification, salaryAccountProvisioningStatus };
    } catch (error) {
      if (!(error instanceof PaymentProviderError)) {
        throw error;
      }

      return {
        verification,
        salaryAccountProvisioningStatus: "FAILED",
        provisioningProviderError: error,
      };
    }
  }

  async submitSalaryAccountIdentity(
    user: KycUser,
    input: Extract<IdentityVerificationInput, { identifier: string }>,
  ): Promise<SupplementaryIdentitySubmissionResult> {
    const primaryVerification = await this.repository.findLatestByUserId(
      user.id,
    );
    if (
      primaryVerification?.status !== "VERIFIED" ||
      (primaryVerification.method !== "PASSPORT" &&
        primaryVerification.method !== "DRIVING_LICENSE")
    ) {
      throw new HttpError(
        403,
        "Approved passport or driver’s license verification is required first",
      );
    }
    if (!user.emailVerified) {
      throw new HttpError(
        403,
        "Verify your email address before provisioning a salary account",
      );
    }

    const result = await this.provider.verifyIdentity(input);
    const identifier = input.identifier;
    const identifierFingerprint =
      result.status === "VERIFIED"
        ? createKycIdentifierFingerprint(
            input.method,
            identifier,
            this.identifierFingerprintSecret,
          )
        : null;
    const verification =
      await this.repository.createSalaryAccountIdentityVerification({
        userId: user.id,
        method: input.method,
        status: result.status,
        failureReason: result.failureReason,
        provider: this.provider.name,
        providerReference: result.providerReference,
        identifierLast4: identifier.slice(-4),
        identifierFingerprint,
        verifiedAt: result.status === "VERIFIED" ? new Date() : null,
      });

    if (verification.status !== "VERIFIED") {
      return {
        verification,
        salaryAccountProvisioningStatus: "NOT_STARTED",
      };
    }

    try {
      const provisioning =
        await this.salaryAccountProvisioner.provisionForVerifiedIdentity(
          user,
          input.method,
          identifier,
          verification,
          verification.id,
        );
      const statuses = provisioning.accounts.map(
        (account) => account.provisioningStatus,
      );
      const salaryAccountProvisioningStatus =
        statuses.length > 0 && statuses.every((status) => status === "ACTIVE")
          ? "ACTIVE"
          : statuses.some((status) => status === "PENDING")
            ? "PENDING"
            : "FAILED";

      return { verification, salaryAccountProvisioningStatus };
    } catch (error) {
      if (!(error instanceof PaymentProviderError)) {
        throw error;
      }

      return {
        verification,
        salaryAccountProvisioningStatus: "FAILED",
        provisioningProviderError: error,
      };
    }
  }

  getLatestStatus(userId: string): Promise<KycVerification | null> {
    return this.repository.findLatestByUserId(userId);
  }

  getLatestSalaryAccountIdentityStatus(
    userId: string,
  ): Promise<SalaryAccountIdentityVerification | null> {
    return this.repository.findLatestSalaryAccountIdentityVerificationByUserId(
      userId,
    );
  }
}
