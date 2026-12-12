import { createHmac, timingSafeEqual } from "node:crypto";
import { settings } from "../../core/settings.js";
import {
  IdentityVerificationProviderError,
  IdentityVerificationWebhookError,
  type IIdentityVerificationProvider,
  type IdentityVerificationInput,
  type IdentityVerificationResult,
  type IdentityVerificationWebhookEvent,
} from "../domain/identity-verification-provider.js";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const getProviderReference = (
  payload: unknown,
  response: Response,
): string | null => {
  if (isRecord(payload)) {
    for (const key of ["reference_id", "request_id", "id"]) {
      if (typeof payload[key] === "string") {
        return payload[key];
      }
    }
  }

  return response.headers.get("x-request-id");
};

export class DojahIdentityVerificationProvider implements IIdentityVerificationProvider {
  readonly name = "dojah";
  private readonly appId: string;
  private readonly secretKey: string;
  private readonly baseUrl: string;
  private readonly webhookSecret?: string;

  constructor(
    appId = settings.dojahAppId,
    secretKey = settings.dojahSecretKey,
    baseUrl = settings.dojahBaseUrl,
    webhookSecret = settings.dojahWebhookSecret,
  ) {
    if (!appId || !secretKey) {
      throw new Error(
        "DOJAH_APP_ID and DOJAH_SECRET_KEY are required when KYC_PROVIDER=dojah",
      );
    }

    this.appId = appId;
    this.secretKey = secretKey;
    this.baseUrl = baseUrl;
    this.webhookSecret = webhookSecret;
  }

  async verifyIdentity(
    input: IdentityVerificationInput,
  ): Promise<IdentityVerificationResult> {
    const path =
      input.method === "BVN" ? "/api/v1/kyc/bvn/full" : "/api/v1/kyc/nin";
    const url = new URL(path, this.baseUrl);
    url.searchParams.set(input.method.toLowerCase(), input.identifier);

    let response: Response;
    try {
      response = await fetch(url, {
        headers: {
          Authorization: this.secretKey,
          AppId: this.appId,
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(10_000),
      });
    } catch (error) {
      throw new IdentityVerificationProviderError(
        error instanceof DOMException && error.name === "TimeoutError"
          ? "Dojah identity verification timed out"
          : "Dojah identity verification request failed",
      );
    }

    const providerReference = response.headers.get("x-request-id");
    if (response.status === 404) {
      return { status: "FAILED", providerReference };
    }

    if (!response.ok) {
      throw new IdentityVerificationProviderError(
        `Dojah identity verification returned HTTP ${response.status}`,
      );
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new IdentityVerificationProviderError(
        "Dojah returned an invalid response",
      );
    }

    if (!isRecord(payload)) {
      return { status: "FAILED", providerReference };
    }

    if (typeof payload.verification_status === "string") {
      switch (payload.verification_status.trim().toLowerCase()) {
        case "ongoing":
        case "pending":
          return {
            status: "PENDING",
            providerReference: getProviderReference(payload, response),
          };
        case "failed":
        case "abandoned":
          return {
            status: "FAILED",
            providerReference: getProviderReference(payload, response),
          };
      }
    }

    if (!isRecord(payload.entity)) {
      return {
        status: "FAILED",
        providerReference: getProviderReference(payload, response),
      };
    }

    return {
      status: "VERIFIED",
      providerReference: getProviderReference(payload, response),
    };
  }

  parseWebhook(
    rawBody: Buffer,
    signature: string | undefined,
  ): IdentityVerificationWebhookEvent {
    if (!this.webhookSecret) {
      throw new IdentityVerificationWebhookError(
        503,
        "Dojah webhook secret is not configured",
      );
    }

    if (!signature || !/^[\da-f]{64}$/i.test(signature)) {
      throw new IdentityVerificationWebhookError(
        401,
        "Invalid Dojah webhook signature",
      );
    }

    const expected = createHmac("sha256", this.webhookSecret)
      .update(rawBody)
      .digest();
    const received = Buffer.from(signature, "hex");
    if (
      received.length !== expected.length ||
      !timingSafeEqual(expected, received)
    ) {
      throw new IdentityVerificationWebhookError(
        401,
        "Invalid Dojah webhook signature",
      );
    }

    let payload: unknown;
    try {
      payload = JSON.parse(rawBody.toString("utf8"));
    } catch {
      throw new IdentityVerificationWebhookError(
        400,
        "Invalid Dojah webhook payload",
      );
    }

    if (
      !isRecord(payload) ||
      typeof payload.reference_id !== "string" ||
      !payload.reference_id.trim()
    ) {
      throw new IdentityVerificationWebhookError(
        400,
        "Dojah webhook is missing a reference",
      );
    }

    const rawMethod = payload.id_type;
    const method =
      typeof rawMethod === "string" ? rawMethod.toUpperCase() : rawMethod;
    if (method !== "BVN" && method !== "NIN") {
      throw new IdentityVerificationWebhookError(
        400,
        "Dojah webhook has an unsupported identity type",
      );
    }

    if (typeof payload.verification_status !== "string") {
      throw new IdentityVerificationWebhookError(
        400,
        "Dojah webhook is missing a verification status",
      );
    }

    let status: IdentityVerificationWebhookEvent["status"];
    switch (payload.verification_status.trim().toLowerCase()) {
      case "ongoing":
      case "pending":
        status = "PENDING";
        break;
      case "failed":
      case "abandoned":
        status = "FAILED";
        break;
      case "completed": {
        const data = isRecord(payload.data) ? payload.data : undefined;
        const governmentData =
          data && isRecord(data.government_data)
            ? data.government_data
            : undefined;
        const identityData =
          governmentData && isRecord(governmentData.data)
            ? governmentData.data[method.toLowerCase()]
            : undefined;
        const identityVerified =
          payload.status === true &&
          governmentData?.status === true &&
          isRecord(identityData) &&
          isRecord(identityData.entity);

        status = identityVerified ? "VERIFIED" : "FAILED";
        break;
      }
      default:
        throw new IdentityVerificationWebhookError(
          400,
          "Dojah webhook has an unsupported verification status",
        );
    }

    return {
      providerReference: payload.reference_id.trim(),
      method,
      status,
    };
  }
}
