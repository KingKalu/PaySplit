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

export type SalaryAccountWithBalance = SalaryAccount & {
  balance: string;
};

export type CreateSalaryAccount = Omit<
  SalaryAccount,
  "id" | "createdAt" | "updatedAt"
>;

export type CreateSalaryAccountWebhookEvent = {
  providerEventId: string;
  eventType: "virtual_account.credited";
  mode: "Test" | "Live";
  providerReference: string;
  providerAccountId: string;
  providerTransactionId: string;
  transactionReference: string;
  transactionStatus: "Succeeded";
  amount: bigint;
  amountPaid: bigint;
  fee: bigint;
  currency: string;
  eventCreatedAt: Date;
  paidAt: Date | null;
};

export interface SalaryAccountRepository {
  findByUserId(userId: string): Promise<SalaryAccount[]>;
  findByUserIdWithBalances(
    userId: string,
  ): Promise<SalaryAccountWithBalance[]>;
  createMany(accounts: CreateSalaryAccount[]): Promise<SalaryAccount[]>;
  recordWebhookEvent(event: CreateSalaryAccountWebhookEvent): Promise<boolean>;
}
