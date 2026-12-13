import type {
  IdentityDocumentType,
  IdentityVerificationStatus,
} from "../../../shared/domain/identity-verification-provider.js";

export type KycVerification = {
  id: string;
  userId: string;
  method: IdentityDocumentType;
  status: IdentityVerificationStatus;
  failureReason: string | null;
  provider: string;
  providerReference: string | null;
  identifierLast4: string | null;
  identifierFingerprint: string | null;
  verifiedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type CreateKycVerification = Omit<
  KycVerification,
  "id" | "createdAt" | "updatedAt"
>;

export type SalaryAccountIdentityVerification = KycVerification;

export type CreateSalaryAccountIdentityVerification = Omit<
  SalaryAccountIdentityVerification,
  "id" | "createdAt" | "updatedAt"
>;

export interface KycRepository {
  create(verification: CreateKycVerification): Promise<KycVerification>;
  createSalaryAccountIdentityVerification(
    verification: CreateSalaryAccountIdentityVerification,
  ): Promise<SalaryAccountIdentityVerification>;
  findLatestByUserId(userId: string): Promise<KycVerification | null>;
  findLatestSalaryAccountIdentityVerificationByUserId(
    userId: string,
  ): Promise<SalaryAccountIdentityVerification | null>;
}
