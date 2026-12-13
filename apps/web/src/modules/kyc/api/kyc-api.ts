import { apiClient } from "../../../lib/api/client";
import type {
  KycStatus,
  KycVerification,
  SubmitKycInput,
  SubmitSalaryAccountIdentityInput,
} from "../types/kyc";

type SubmitKycResponse = {
  verification: KycVerification;
  salaryAccountProvisioningStatus:
    | "NOT_STARTED"
    | "ACTIVE"
    | "PENDING"
    | "FAILED"
    | "BVN_NIN_REQUIRED"
    | "EMAIL_VERIFICATION_REQUIRED";
};

export type KycSubmission = SubmitKycResponse;
export type SalaryAccountIdentitySubmission = Omit<
  SubmitKycResponse,
  "verification"
> & {
  verification: Omit<KycVerification, "method"> & {
    method: "BVN" | "NIN";
  };
};

export const getKycStatus = async (): Promise<KycStatus> => {
  const { data } = await apiClient.get<KycStatus>("/kyc/status");
  return data;
};

export const submitKyc = async (
  input: SubmitKycInput,
): Promise<KycSubmission> => {
  const { data } = await apiClient.post<SubmitKycResponse>("/kyc", input);
  return data;
};

export const submitSalaryAccountIdentity = async (
  input: SubmitSalaryAccountIdentityInput,
): Promise<SalaryAccountIdentitySubmission> => {
  const { data } = await apiClient.post<SalaryAccountIdentitySubmission>(
    "/kyc/salary-account-identity",
    input,
  );
  return data;
};
