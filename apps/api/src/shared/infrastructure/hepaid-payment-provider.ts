import { z } from "zod";
import { settings } from "../../core/settings.js";
import { PaymentProviderError } from "../domain/payment-provider.js";
import type {
  CreatePaymentInput,
  PaymentProvider,
  PaymentResult,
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
    if (!this.secretKey) {
      throw new PaymentProviderError("HEPAID_SECRET_KEY is not configured");
    }

    if (!idempotencyKey.trim()) {
      throw new PaymentProviderError("An idempotency key is required");
    }

    let response: Response;
    try {
      response = await fetch(
        `${this.baseUrl.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${this.secretKey}`,
            Accept: "application/json",
            "Content-Type": "application/json",
            "Idempotency-Key": idempotencyKey,
          },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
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
