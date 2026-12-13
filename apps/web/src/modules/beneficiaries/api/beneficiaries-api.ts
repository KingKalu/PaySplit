import { apiClient } from "../../../lib/api/client";

export type BeneficiaryCategory =
  | "FAMILY"
  | "PERSONAL"
  | "RENT"
  | "UTILITIES"
  | "EDUCATION"
  | "BILLS"
  | "OTHER";

export type Beneficiary = {
  id: string;
  name: string;
  category: BeneficiaryCategory;
  bankCode: string | null;
  bankName: string;
  accountNumber: string;
  accountName: string;
  paymentNarration: string | null;
};

export type SupportedBank = {
  code: string;
  name: string;
  logoUrl: string | null;
};

export type ResolvedAccount = {
  bankCode: string;
  accountNumber: string;
  accountName: string;
  bankName: string | null;
};

export type CreateBeneficiaryInput = {
  name: string;
  category: BeneficiaryCategory;
  bankCode: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  paymentNarration?: string;
};

export const getBeneficiaries = async (): Promise<Beneficiary[]> => {
  const { data } = await apiClient.get<{ beneficiaries: Beneficiary[] }>(
    "/beneficiaries",
  );
  return data.beneficiaries;
};

export const getSupportedBanks = async (): Promise<SupportedBank[]> => {
  const { data } = await apiClient.get<{ banks: SupportedBank[] }>(
    "/beneficiaries/banks",
  );
  return data.banks;
};

export const resolveBankAccount = async (
  bankCode: string,
  accountNumber: string,
): Promise<ResolvedAccount> => {
  const { data } = await apiClient.post<{ account: ResolvedAccount }>(
    "/beneficiaries/account-name",
    { bankCode, accountNumber },
  );
  return data.account;
};

export const createBeneficiary = async (
  input: CreateBeneficiaryInput,
): Promise<Beneficiary> => {
  const { data } = await apiClient.post<{ beneficiary: Beneficiary }>(
    "/beneficiaries",
    input,
  );
  return data.beneficiary;
};
