import { settings } from "../../core/settings.js";
import {
  IdentityVerificationProviderError,
  type IIdentityVerificationProvider,
  type IdentityVerificationInput,
  type IdentityVerificationResult,
} from "../domain/identity-verification-provider.js";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const getFetchFailureReason = (error: unknown): string => {
  if (error instanceof DOMException && error.name === "TimeoutError") {
    return "Dojah identity verification timed out";
  }

  const cause = isRecord(error) && isRecord(error.cause) ? error.cause : null;
  const code = cause && typeof cause.code === "string" ? cause.code : null;
  if (code && /^[A-Z0-9_]+$/.test(code)) {
    return `Dojah identity verification request failed (${code})`;
  }

  const name = error instanceof Error ? error.name : "UnknownError";
  return `Dojah identity verification request failed (${name})`;
};

const getProviderErrorDetail = (payload: unknown): string | null => {
  if (!isRecord(payload)) {
    return null;
  }

  for (const key of ["message", "error_description", "error", "code"]) {
    const value = payload[key];
    if (typeof value === "string") {
      return value;
    }
    if (isRecord(value) && typeof value.message === "string") {
      return value.message;
    }
  }

  return null;
};

const sanitizeProviderErrorDetail = (
  detail: string,
  sensitiveValues: string[],
): string => {
  let sanitized = detail;
  for (const value of sensitiveValues) {
    if (value) {
      sanitized = sanitized.replaceAll(value, "[redacted]");
    }
  }

  return sanitized
    .replace(/\b[A-Za-z0-9+/_-]{32,}={0,2}\b/g, "[redacted]")
    .replace(/\b\d{7,}\b/g, "[redacted]")
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .trim()
    .slice(0, 240);
};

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

  constructor(
    appId = settings.dojahAppId,
    secretKey = settings.dojahSecretKey,
    baseUrl = settings.dojahBaseUrl,
  ) {
    if (!appId || !secretKey) {
      throw new Error(
        "DOJAH_APP_ID and DOJAH_SECRET_KEY are required when KYC_PROVIDER=dojah",
      );
    }

    this.appId = appId;
    this.secretKey = secretKey;
    this.baseUrl = baseUrl;
  }

  async verifyIdentity(
    input: IdentityVerificationInput,
  ): Promise<IdentityVerificationResult> {
    const path =
      input.method === "BVN"
        ? "/api/v1/kyc/bvn/verify"
        : "/api/v1/kyc/nin/verify";
    const url = new URL(path, this.baseUrl);
    const selfieImage = input.selfieImage.replace(
      /^data:image\/(?:jpeg|png|webp);base64,/i,
      "",
    );

    let response: Response;
    try {
      response = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: this.secretKey,
          AppId: this.appId,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          [input.method.toLowerCase()]: input.identifier,
          selfie_image: selfieImage,
        }),
        signal: AbortSignal.timeout(30_000),
      });
    } catch (error) {
      throw new IdentityVerificationProviderError(getFetchFailureReason(error));
    }

    const providerReference = response.headers.get("x-request-id");
    if (response.status === 404) {
      return {
        status: "FAILED",
        failureReason: `No matching ${input.method} record was found.`,
        providerReference,
      };
    }

    if (!response.ok) {
      let errorPayload: unknown;
      try {
        errorPayload = await response.json();
      } catch {
        errorPayload = null;
      }

      const detail = getProviderErrorDetail(errorPayload);
      if (
        response.status === 400 &&
        detail
          ?.trim()
          .replace(/[.!?]+$/, "")
          .toLowerCase() === `${input.method.toLowerCase()} not found`
      ) {
        return {
          status: "FAILED",
          failureReason: `No matching ${input.method} record was found.`,
          providerReference,
        };
      }

      const safeDetail = detail
        ? sanitizeProviderErrorDetail(detail, [
            input.identifier,
            input.selfieImage,
            selfieImage,
            this.appId,
            this.secretKey,
          ])
        : null;
      const requestId = response.headers
        .get("x-request-id")
        ?.replace(/[^A-Za-z0-9._-]/g, "")
        .slice(0, 100);

      throw new IdentityVerificationProviderError(
        [
          `Dojah identity verification returned HTTP ${response.status}`,
          safeDetail && `provider message: ${safeDetail}`,
          requestId && `request ID: ${requestId}`,
        ]
          .filter(Boolean)
          .join("; "),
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
      return {
        status: "FAILED",
        failureReason: "The provider returned an invalid identity response.",
        providerReference,
      };
    }

    if (typeof payload.verification_status === "string") {
      switch (payload.verification_status.trim().toLowerCase()) {
        case "ongoing":
        case "pending":
          return {
            status: "PENDING",
            failureReason: null,
            providerReference: getProviderReference(payload, response),
          };
        case "failed":
        case "abandoned":
          return {
            status: "FAILED",
            failureReason:
              "The provider reported that identity verification failed.",
            providerReference: getProviderReference(payload, response),
          };
      }
    }

    if (!isRecord(payload.entity)) {
      return {
        status: "FAILED",
        failureReason: "The provider did not return identity data.",
        providerReference: getProviderReference(payload, response),
      };
    }

    const selfieVerification = payload.entity.selfie_verification;
    if (
      !isRecord(selfieVerification) ||
      typeof selfieVerification.match !== "boolean"
    ) {
      return {
        status: "FAILED",
        failureReason: "The provider did not return a selfie-match result.",
        providerReference: getProviderReference(payload, response),
      };
    }

    return {
      status: selfieVerification.match ? "VERIFIED" : "FAILED",
      failureReason: selfieVerification.match
        ? null
        : `The selfie did not match the ${input.method} identity photo.`,
      providerReference: getProviderReference(payload, response),
    };
  }
}
