import { apiClient } from "../../../lib/api/client";
import type {
  KycStatus,
  KycVerification,
  SubmitKycInput,
} from "../types/kyc";

type SubmitKycResponse = {
  verification: KycVerification;
};

export const getKycStatus = async (): Promise<KycStatus> => {
  const { data } = await apiClient.get<KycStatus>("/kyc/status");
  return data;
};

export const submitKyc = async (
  input: SubmitKycInput,
): Promise<KycVerification> => {
  const { data } = await apiClient.post<SubmitKycResponse>("/kyc", input);
  return data.verification;
};
