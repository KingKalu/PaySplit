import { apiClient } from "../../../lib/api/client";

export type SalaryAccount = {
  id: string;
  bankCode: string;
  bankName: string;
  accountNumber: string;
  provisioningStatus: "PENDING" | "ACTIVE" | "FAILED" | "DEALLOCATED";
  createdAt: string;
  balance: string;
};

export type SalaryAccountProvisioningStatus =
  "NOT_STARTED" | "ACTIVE" | "PENDING" | "FAILED";

export const getSalaryAccountProvisioningStatus = (
  accounts: Array<Pick<SalaryAccount, "provisioningStatus">> | undefined,
): SalaryAccountProvisioningStatus => {
  if (!accounts?.length) {
    return "NOT_STARTED";
  }
  if (accounts.some((account) => account.provisioningStatus === "ACTIVE")) {
    return "ACTIVE";
  }
  if (accounts.some((account) => account.provisioningStatus === "PENDING")) {
    return "PENDING";
  }
  return "FAILED";
};

export const getSalaryAccounts = async (): Promise<SalaryAccount[]> => {
  const { data } = await apiClient.get<{ accounts: SalaryAccount[] }>(
    "/salary-accounts",
  );
  return data.accounts;
};

export const provisionSalaryAccount = async (input: {
  method: "BVN" | "NIN";
  identifier: string;
}): Promise<SalaryAccountProvisioningStatus> => {
  const { data } = await apiClient.post<{
    accounts: Array<Pick<SalaryAccount, "provisioningStatus">>;
  }>("/salary-accounts", input);
  return getSalaryAccountProvisioningStatus(data.accounts);
};
