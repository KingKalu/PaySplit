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

export const getSalaryAccounts = async (): Promise<SalaryAccount[]> => {
  const { data } = await apiClient.get<{ accounts: SalaryAccount[] }>(
    "/salary-accounts",
  );
  return data.accounts;
};
