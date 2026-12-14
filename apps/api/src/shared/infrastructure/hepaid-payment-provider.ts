import { z } from "zod";
import { settings } from "../../core/settings.js";
import { PaymentProviderError } from "../domain/payment-provider.js";
import type {
  CreatePaymentInput,
  CreateBankTransferInput,
  BankTransferResult,
  PaymentProvider,
  PaymentResult,
  ResolveBankAccountInput,
  ResolvedBankAccount,
  SupportedBank,
  VirtualAccountProvisioningInput,
  VirtualAccountProvisioningResult,
} from "../domain/payment-provider.js";

const providerEnvelopeSchema = z.object({
  success: z.boolean(),
  data: z.unknown().nullable(),
  error: z
    .object({
      code: z.string(),
    })
    .nullable(),
});

const virtualAccountResponseSchema = z.object({
  id: z.string(),
  reference: z.string(),
  status: z.enum(["Pending", "Active", "Failed", "Deallocated"]),
  failureReason: z.string().nullable(),
  accounts: z.array(
    z.object({
      bankCode: z.string(),
      bankName: z.string(),
      accountNumber: z.string(),
    }),
  ),
});

const paymentResponseSchema = z.object({
  reference: z.string(),
  status: z.enum(["Pending", "Succeeded", "Failed", "Abandoned"]),
  amount: z.number().int(),
  amountPaid: z.number().int(),
  currency: z.string(),
  checkoutUrl: z.string().url().nullable(),
  failureReason: z.string().nullable(),
});

const supportedBankSchema = z.object({
  code: z.string(),
  name: z.string(),
  logoUrl: z.string().url().nullable(),
});

const resolvedBankAccountSchema = z.object({
  bankCode: z.string(),
  accountNumber: z.string(),
  accountName: z.string(),
  bankName: z.string().nullable(),
});

const bankTransferResponseSchema = z.object({
  id: z.string(),
  reference: z.string(),
  mode: z.enum(["Test", "Live"]),
  status: z.enum(["Pending", "Processing", "Succeeded", "Failed", "Reversed"]),
  amount: z.number().int().safe().nonnegative(),
  currency: z.string().regex(/^[A-Z]{3}$/),
  fee: z.number().int().safe().nonnegative(),
  failureReason: z.string().nullable(),
  completedAt: z.string().datetime({ offset: true }).nullable(),
});

const getSafeProviderCode = (code: unknown): string | null =>
  typeof code === "string" && /^[a-z0-9_]+$/.test(code) ? code : null;

const getNetworkFailureCode = (error: unknown): string | null => {
  if (typeof error !== "object" || error === null || !("cause" in error)) {
    return null;
  }

  const cause = error.cause;
  if (typeof cause !== "object" || cause === null || !("code" in cause)) {
    return null;
  }

  const code = cause.code;
  return typeof code === "string" && /^[A-Z0-9_]+$/.test(code) ? code : null;
};

const mapVirtualAccountStatus = (
  status: z.infer<typeof virtualAccountResponseSchema>["status"],
): VirtualAccountProvisioningResult["status"] => {
  switch (status) {
    case "Pending":
      return "PENDING";
    case "Active":
      return "ACTIVE";
    case "Failed":
      return "FAILED";
    case "Deallocated":
      return "DEALLOCATED";
  }
};

const mapPaymentStatus = (
  status: z.infer<typeof paymentResponseSchema>["status"],
): PaymentResult["status"] => {
  switch (status) {
    case "Pending":
      return "PENDING";
    case "Succeeded":
      return "SUCCEEDED";
    case "Failed":
      return "FAILED";
    case "Abandoned":
      return "ABANDONED";
  }
};

const mapTransferStatus = (
  status: z.infer<typeof bankTransferResponseSchema>["status"],
): BankTransferResult["status"] => {
  switch (status) {
    case "Pending":
      return "PENDING";
    case "Processing":
      return "PROCESSING";
    case "Succeeded":
      return "SUCCEEDED";
    case "Failed":
      return "FAILED";
    case "Reversed":
      return "REVERSED";
  }
};

export class HePaidPaymentProvider implements PaymentProvider {
  readonly name = "hepaid";

  constructor(
    private readonly secretKey = settings.hepaidSecretKey,
    private readonly baseUrl = settings.hepaidBaseUrl,
  ) {}

  async provisionVirtualAccount(
    input: VirtualAccountProvisioningInput,
  ): Promise<VirtualAccountProvisioningResult> {
    const data = await this.post(
      "virtual-accounts",
      input.idempotencyKey,
      {
        reference: input.reference,
        customer: input.customer,
        currency: "NGN",
        identity: {
          type: input.identity.type === "BVN" ? "Bvn" : "Nin",
          number: input.identity.number,
        },
      },
      virtualAccountResponseSchema,
    );

    return {
      providerAccountId: data.id,
      reference: data.reference,
      status: mapVirtualAccountStatus(data.status),
      failureReason: data.failureReason,
      accounts: data.accounts,
    };
  }

  async createPayment(input: CreatePaymentInput): Promise<PaymentResult> {
    const data = await this.post(
      "transactions",
      input.idempotencyKey,
      {
        reference: input.reference,
        amount: input.amount,
        currency: input.currency,
        customer: input.customer,
        ...(input.description ? { description: input.description } : {}),
        ...(input.callbackUrl ? { callbackUrl: input.callbackUrl } : {}),
      },
      paymentResponseSchema,
    );

    return this.toPaymentResult(data);
  }

  async verifyPayment(
    reference: string,
    idempotencyKey: string,
  ): Promise<PaymentResult> {
    const data = await this.post(
      `transactions/${encodeURIComponent(reference)}/verify`,
      idempotencyKey,
      undefined,
      paymentResponseSchema,
    );

    return this.toPaymentResult(data);
  }

  listSupportedBanks(): Promise<SupportedBank[]> {
    const query = new URLSearchParams({ currency: "NGN" });
    return this.get(`banks?${query}`, z.array(supportedBankSchema));
  }

  resolveBankAccount(
    input: ResolveBankAccountInput,
  ): Promise<ResolvedBankAccount> {
    const query = new URLSearchParams({
      currency: "NGN",
      bankCode: input.bankCode,
      accountNumber: input.accountNumber,
    });
    return this.get(`banks/resolve?${query}`, resolvedBankAccountSchema);
  }

  async createBankTransfer(
    input: CreateBankTransferInput,
  ): Promise<BankTransferResult> {
    const data = await this.post(
      "transfers",
      input.idempotencyKey,
      {
        reference: input.reference,
        amount: input.amount,
        currency: input.currency,
        recipient: input.recipient,
        narration: input.narration,
      },
      bankTransferResponseSchema,
    );

    return this.toBankTransferResult(data);
  }

  async getBankTransfer(reference: string): Promise<BankTransferResult> {
    const data = await this.get(
      `transfers/${encodeURIComponent(reference)}`,
      bankTransferResponseSchema,
    );

    return this.toBankTransferResult(data);
  }

  private toBankTransferResult(
    data: z.infer<typeof bankTransferResponseSchema>,
  ): BankTransferResult {
    return {
      id: data.id,
      reference: data.reference,
      mode: data.mode,
      status: mapTransferStatus(data.status),
      amount: data.amount,
      currency: data.currency,
      fee: data.fee,
      failureReason: data.failureReason,
      completedAt: data.completedAt ? new Date(data.completedAt) : null,
    };
  }

  private toPaymentResult(data: z.infer<typeof paymentResponseSchema>) {
    return {
      reference: data.reference,
      status: mapPaymentStatus(data.status),
      amount: data.amount,
      amountPaid: data.amountPaid,
      currency: data.currency,
      checkoutUrl: data.checkoutUrl,
      failureReason: data.failureReason,
    };
  }

  private async post<T extends z.ZodType>(
    path: string,
    idempotencyKey: string,
    body: unknown,
    dataSchema: T,
  ): Promise<z.infer<T>> {
    if (!idempotencyKey.trim()) {
      throw new PaymentProviderError("An idempotency key is required");
    }

    return this.request(
      path,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      },
      dataSchema,
    );
  }

  private get<T extends z.ZodType>(
    path: string,
    dataSchema: T,
  ): Promise<z.infer<T>> {
    return this.request(path, { method: "GET" }, dataSchema);
  }

  private async request<T extends z.ZodType>(
    path: string,
    init: RequestInit,
    dataSchema: T,
  ): Promise<z.infer<T>> {
    if (!this.secretKey) {
      throw new PaymentProviderError("HEPAID_SECRET_KEY is not configured");
    }

    let response: Response;
    try {
      const headers = new Headers(init.headers);
      headers.set("Authorization", `Bearer ${this.secretKey}`);
      headers.set("Accept", "application/json");
      response = await fetch(
        `${this.baseUrl.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`,
        {
          ...init,
          headers,
          signal: AbortSignal.timeout(30_000),
        },
      );
    } catch (error) {
      const code = getNetworkFailureCode(error);
      throw new PaymentProviderError(
        `HePaid request failed${code ? ` (${code})` : ""}`,
        code,
      );
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new PaymentProviderError(
        `HePaid returned invalid JSON (HTTP ${response.status})`,
      );
    }

    const envelope = providerEnvelopeSchema.safeParse(payload);
    if (!envelope.success) {
      throw new PaymentProviderError(
        `HePaid returned an invalid response (HTTP ${response.status})`,
      );
    }

    if (!response.ok || !envelope.data.success) {
      const providerCode = getSafeProviderCode(envelope.data.error?.code);
      throw new PaymentProviderError(
        `HePaid returned HTTP ${response.status}${providerCode ? ` (${providerCode})` : ""}`,
        providerCode,
      );
    }

    const data = dataSchema.safeParse(envelope.data.data);
    if (!data.success) {
      throw new PaymentProviderError(
        "HePaid returned an invalid success response",
      );
    }

    return data.data;
  }
}
