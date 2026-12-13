export type IdentityDocumentType =
  "BVN" | "NIN" | "PASSPORT" | "DRIVING_LICENSE";
export type KycStatusValue =
  "NOT_SUBMITTED" | "PENDING" | "VERIFIED" | "FAILED";

export type KycStatus = {
  status: KycStatusValue;
  failureReason: string | null;
  method: IdentityDocumentType | null;
  verifiedAt: string | null;
  updatedAt: string | null;
  sandboxTestIdentifiers?: {
    BVN: string;
    NIN: string;
  } | null;
  salaryAccountIdentityVerification?: {
    method: "BVN" | "NIN";
    status: Exclude<KycStatusValue, "NOT_SUBMITTED">;
    failureReason: string | null;
    verifiedAt: string | null;
    updatedAt: string;
  } | null;
};

export type KycVerification = {
  id: string;
  userId: string;
  method: IdentityDocumentType;
  status: Exclude<KycStatusValue, "NOT_SUBMITTED">;
  failureReason: string | null;
  provider: string;
  providerReference: string | null;
  identifierLast4: string | null;
  verifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type SubmitKycInput =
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

export type SubmitSalaryAccountIdentityInput = {
  method: "BVN" | "NIN";
  identifier: string;
  selfieImage: string;
};
