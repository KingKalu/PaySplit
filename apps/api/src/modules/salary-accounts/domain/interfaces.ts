import type { VirtualAccountProvisioningStatus } from "../../../shared/domain/payment-provider.js";

export type SalaryAccount = {
  id: string;
  userId: string;
  provider: string;
  providerReference: string;
  providerAccountId: string;
  bankCode: string;
  bankName: string;
  accountNumber: string;
  provisioningStatus: VirtualAccountProvisioningStatus;
  failureReason: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type CreateSalaryAccount = Omit<
  SalaryAccount,
  "id" | "createdAt" | "updatedAt"
>;

export interface SalaryAccountRepository {
  findByUserId(userId: string): Promise<SalaryAccount[]>;
  createMany(accounts: CreateSalaryAccount[]): Promise<SalaryAccount[]>;
}
