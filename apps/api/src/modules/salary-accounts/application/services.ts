import { timingSafeEqual } from "node:crypto";
import { HttpError } from "../../../core/http/error-handler.js";
import {
  type PaymentIdentityDocumentType,
  PaymentProviderError,
  type PaymentProvider,
} from "../../../shared/domain/payment-provider.js";
import { createKycIdentifierFingerprint } from "../../../shared/infrastructure/kyc-identifier-fingerprint.js";
import type {
  KycRepository,
  SalaryAccountIdentityVerification,
} from "../../kyc/domain/interfaces.js";
import type {
  CreateSalaryAccountWebhookEvent,
  SalaryAccount,
  SalaryAccountWithBalance,
  SalaryAccountRepository,
} from "../domain/interfaces.js";

type SalaryAccountOwner = {
  id: string;
  email: string;
  name: string;
};

const isSameFingerprint = (left: string, right: string): boolean => {
  if (!/^[a-f0-9]{64}$/i.test(left) || !/^[a-f0-9]{64}$/i.test(right)) {
    return false;
  }

  const leftBuffer = Buffer.from(left, "hex");
  const rightBuffer = Buffer.from(right, "hex");
  return (
    leftBuffer.length === rightBuffer.length &&
    leftBuffer.length > 0 &&
    timingSafeEqual(leftBuffer, rightBuffer)
  );
};

export class SalaryAccountService {
  constructor(
    private readonly paymentProvider: PaymentProvider,
    private readonly salaryAccountRepository: SalaryAccountRepository,
    private readonly kycRepository: KycRepository,
    private readonly identifierFingerprintSecret: string | undefined,
  ) {}

  getForUser(userId: string): Promise<SalaryAccount[]> {
    return this.salaryAccountRepository.findByUserId(userId);
  }

  getForUserWithBalances(userId: string): Promise<SalaryAccountWithBalance[]> {
    return this.salaryAccountRepository.findByUserIdWithBalances(userId);
  }

  recordWebhookEvent(event: CreateSalaryAccountWebhookEvent): Promise<boolean> {
    return this.salaryAccountRepository.recordWebhookEvent(event);
  }

  async provisionForUser(
    user: SalaryAccountOwner,
    method: PaymentIdentityDocumentType,
    identifier: string,
  ): Promise<{ accounts: SalaryAccount[]; created: boolean }> {
    const latestVerification = await this.kycRepository.findLatestByUserId(
      user.id,
    );
    if (latestVerification?.status !== "VERIFIED") {
      throw new HttpError(
        403,
        "KYC verification is required before salary account provisioning",
      );
    }
    if (latestVerification.method !== method) {
      if (
        latestVerification.method === "PASSPORT" ||
        latestVerification.method === "DRIVING_LICENSE"
      ) {
        const supplementaryVerification =
          await this.kycRepository.findLatestSalaryAccountIdentityVerificationByUserId(
            user.id,
          );
        if (supplementaryVerification?.method === method) {
          return this.provisionForVerifiedIdentity(
            user,
            method,
            identifier,
            supplementaryVerification,
          );
        }
      }

      throw new HttpError(
        403,
        "The identity document must match your verified KYC document",
      );
    }
    if (!latestVerification.identifierFingerprint) {
      throw new HttpError(
        409,
        "Complete identity verification again before provisioning a salary account",
      );
    }

    const fingerprint = createKycIdentifierFingerprint(
      method,
      identifier,
      this.identifierFingerprintSecret,
    );
    if (
      !isSameFingerprint(fingerprint, latestVerification.identifierFingerprint)
    ) {
      throw new HttpError(
        403,
        "The identity number does not match your verified KYC record",
      );
    }

    return this.provisionWithVerifiedIdentity(
      user,
      method,
      identifier,
      fingerprint,
    );
  }

  async provisionForVerifiedIdentity(
    user: SalaryAccountOwner,
    method: PaymentIdentityDocumentType,
    identifier: string,
    verification: SalaryAccountIdentityVerification,
  ): Promise<{ accounts: SalaryAccount[]; created: boolean }> {
    const latestKyc = await this.kycRepository.findLatestByUserId(user.id);
    if (latestKyc?.status !== "VERIFIED") {
      throw new HttpError(
        403,
        "KYC verification is required before salary account provisioning",
      );
    }
    if (
      verification.userId !== user.id ||
      verification.status !== "VERIFIED" ||
      verification.method !== method
    ) {
      throw new HttpError(
        403,
        "A verified BVN or NIN is required for salary account provisioning",
      );
    }
    if (!verification.identifierFingerprint) {
      throw new HttpError(
        409,
        "Complete identity verification again before provisioning a salary account",
      );
    }

    const fingerprint = createKycIdentifierFingerprint(
      method,
      identifier,
      this.identifierFingerprintSecret,
    );
    if (!isSameFingerprint(fingerprint, verification.identifierFingerprint)) {
      throw new HttpError(
        403,
        "The identity number does not match the verified provisioning identity",
      );
    }

    return this.provisionWithVerifiedIdentity(
      user,
      method,
      identifier,
      fingerprint,
    );
  }

  private async provisionWithVerifiedIdentity(
    user: SalaryAccountOwner,
    method: PaymentIdentityDocumentType,
    identifier: string,
    fingerprint: string,
  ): Promise<{ accounts: SalaryAccount[]; created: boolean }> {
    const existingAccounts = await this.salaryAccountRepository.findByUserId(
      user.id,
    );
    if (existingAccounts.length > 0) {
      return { accounts: existingAccounts, created: false };
    }

    const providerReference = `salary-${user.id}-${fingerprint.slice(0, 12)}`;
    const result = await this.paymentProvider.provisionVirtualAccount({
      reference: providerReference,
      idempotencyKey: `salary-provision-${fingerprint}`,
      customer: {
        email: user.email,
        name: user.name,
        externalId: user.id,
      },
      identity: {
        type: method,
        number: identifier,
      },
    });

    if (result.accounts.length === 0) {
      throw new PaymentProviderError(
        "HePaid did not return any bank account details for the salary account",
      );
    }

    const accounts = await this.salaryAccountRepository.createMany(
      result.accounts.map((account) => ({
        userId: user.id,
        provider: this.paymentProvider.name,
        providerReference: result.reference,
        providerAccountId: result.providerAccountId,
        bankCode: account.bankCode,
        bankName: account.bankName,
        accountNumber: account.accountNumber,
        provisioningStatus: result.status,
        failureReason: result.failureReason,
      })),
    );

    return { accounts, created: true };
  }
}
