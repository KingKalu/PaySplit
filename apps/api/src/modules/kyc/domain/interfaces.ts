import type {
  IdentityDocumentType,
  IdentityVerificationStatus,
} from "../../../shared/domain/identity-verification-provider.js";

export type KycVerification = {
  id: string;
  userId: string;
  method: IdentityDocumentType;
  status: IdentityVerificationStatus;
  provider: string;
  providerReference: string | null;
  identifierLast4: string | null;
  verifiedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type CreateKycVerification = Omit<
  KycVerification,
  "id" | "createdAt" | "updatedAt"
>;

export interface KycRepository {
  create(verification: CreateKycVerification): Promise<KycVerification>;
  findLatestByUserId(userId: string): Promise<KycVerification | null>;
  updateStatusByProviderReference(input: {
    provider: string;
    providerReference: string;
    status: IdentityVerificationStatus;
    method?: IdentityDocumentType;
  }): Promise<boolean>;
}
