export type PaymentIdentityDocumentType = "BVN" | "NIN";

export type VirtualAccountProvisioningStatus =
  "PENDING" | "ACTIVE" | "FAILED" | "DEALLOCATED";

export type PaymentStatus = "PENDING" | "SUCCEEDED" | "FAILED" | "ABANDONED";

export type VirtualAccountProvisioningInput = {
  reference: string;
  idempotencyKey: string;
  customer: {
    email: string;
    name: string;
    externalId: string;
  };
  identity: {
    type: PaymentIdentityDocumentType;
    number: string;
  };
};

export type VirtualAccountProvisioningResult = {
  providerAccountId: string;
  reference: string;
  status: VirtualAccountProvisioningStatus;
  failureReason: string | null;
  accounts: Array<{
    bankCode: string;
    bankName: string;
    accountNumber: string;
  }>;
};

export type CreatePaymentInput = {
  reference: string;
  idempotencyKey: string;
  amount: number;
  currency: string;
  customer: {
    email: string;
    name?: string;
  };
  description?: string;
  callbackUrl?: string;
};

export type PaymentResult = {
  reference: string;
  status: PaymentStatus;
  amount: number;
  amountPaid: number;
  currency: string;
  checkoutUrl: string | null;
  failureReason: string | null;
};

export type SupportedBank = {
  code: string;
  name: string;
  logoUrl: string | null;
};

export type ResolveBankAccountInput = {
  bankCode: string;
  accountNumber: string;
};

export type ResolvedBankAccount = ResolveBankAccountInput & {
  accountName: string;
  bankName: string | null;
};

export class PaymentProviderError extends Error {
  constructor(
    message: string,
    public readonly providerCode: string | null = null,
  ) {
    super(message);
    this.name = "PaymentProviderError";
  }
}

export interface PaymentProvider {
  readonly name: string;
  provisionVirtualAccount(
    input: VirtualAccountProvisioningInput,
  ): Promise<VirtualAccountProvisioningResult>;
  createPayment(input: CreatePaymentInput): Promise<PaymentResult>;
  verifyPayment(
    reference: string,
    idempotencyKey: string,
  ): Promise<PaymentResult>;
  listSupportedBanks(): Promise<SupportedBank[]>;
  resolveBankAccount(
    input: ResolveBankAccountInput,
  ): Promise<ResolvedBankAccount>;
}
