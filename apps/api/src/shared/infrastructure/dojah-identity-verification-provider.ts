import { settings } from "../../core/settings.js";
import {
  IdentityVerificationProviderError,
  type IIdentityVerificationProvider,
  type IdentityVerificationInput,
  type IdentityVerificationResult,
} from "../domain/identity-verification-provider.js";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const getProviderReference = (
  payload: unknown,
  response: Response,
): string | null => {
  if (isRecord(payload)) {
    for (const key of ["request_id", "reference_id", "id"]) {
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

    if (!isRecord(payload) || !isRecord(payload.entity)) {
      return { status: "FAILED", providerReference };
    }

    return {
      status: "VERIFIED",
      providerReference: getProviderReference(payload, response),
    };
  }
}
