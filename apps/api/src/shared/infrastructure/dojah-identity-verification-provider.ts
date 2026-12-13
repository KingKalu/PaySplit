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

const stripImageDataUrl = (image: string): string =>
  image.replace(/^data:image\/(?:jpeg|png|webp);base64,/i, "");

const requestDojah = async ({
  appId,
  secretKey,
  baseUrl,
  path,
  body,
}: {
  appId: string;
  secretKey: string;
  baseUrl: string;
  path: string;
  body: Record<string, unknown>;
}): Promise<{ response: Response; payload: unknown }> => {
  const url = new URL(path, baseUrl);
  let response: Response;

  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: secretKey,
        AppId: appId,
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });
  } catch (error) {
    throw new IdentityVerificationProviderError(getFetchFailureReason(error));
  }

  try {
    return { response, payload: await response.json() };
  } catch {
    if (response.ok) {
      throw new IdentityVerificationProviderError(
        "Dojah returned an invalid response",
      );
    }
    return { response, payload: null };
  }
};

const throwForProviderError = (
  response: Response,
  payload: unknown,
  sensitiveValues: string[],
): void => {
  if (response.ok) {
    return;
  }

  const detail = getProviderErrorDetail(payload);
  const safeDetail = detail
    ? sanitizeProviderErrorDetail(detail, sensitiveValues)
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
};

const getEntity = (payload: unknown): Record<string, unknown> | null =>
  isRecord(payload) && isRecord(payload.entity) ? payload.entity : null;

const getDocumentIdentifier = (entity: Record<string, unknown>): string | null => {
  if (!Array.isArray(entity.text_data)) {
    return null;
  }

  const identifier = entity.text_data.find(
    (field) =>
      isRecord(field) &&
      [
        "document_number",
        "passport_number",
        "license_number",
        "driver_license_number",
        "id_number",
      ].includes(String(field.field_key)) &&
      field.status === 1 &&
      typeof field.value === "string",
  );

  return isRecord(identifier) && typeof identifier.value === "string"
    ? identifier.value
    : null;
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
    if ("identifier" in input) {
      return this.verifyNigerianIdentity(input);
    }

    return this.verifyInternationalDocument(input);
  }

  private async checkLiveness(selfieImage: string): Promise<boolean> {
    const image = stripImageDataUrl(selfieImage);
    const { response, payload } = await requestDojah({
      appId: this.appId,
      secretKey: this.secretKey,
      baseUrl: this.baseUrl,
      path: "/api/v1/ml/liveness",
      body: { image },
    });
    throwForProviderError(response, payload, [selfieImage, image]);

    const liveness = getEntity(payload)?.liveness;
    if (!isRecord(liveness) || typeof liveness.liveness_check !== "boolean") {
      throw new IdentityVerificationProviderError(
        "Dojah returned an invalid liveness response",
      );
    }

    return liveness.liveness_check;
  }

  private async verifyNigerianIdentity(
    input: Extract<IdentityVerificationInput, { identifier: string }>,
  ): Promise<IdentityVerificationResult> {
    const livenessPassed = await this.checkLiveness(input.selfieImage);
    if (!livenessPassed) {
      return {
        status: "FAILED",
        failureReason: "The selfie liveness check did not pass.",
        providerReference: null,
      };
    }

    const image = stripImageDataUrl(input.selfieImage);
    const { response, payload } = await requestDojah({
      appId: this.appId,
      secretKey: this.secretKey,
      baseUrl: this.baseUrl,
      path: `/api/v1/kyc/${input.method.toLowerCase()}/verify`,
      body: {
        [input.method.toLowerCase()]: input.identifier,
        selfie_image: image,
      },
    });
    const providerReference = getProviderReference(payload, response);
    const notFoundDetail = getProviderErrorDetail(payload);

    if (
      response.status === 404 ||
      (response.status === 400 &&
        notFoundDetail
          ?.trim()
          .replace(/[.!?]+$/, "")
          .toLowerCase() === `${input.method.toLowerCase()} not found`)
    ) {
      return {
        status: "FAILED",
        failureReason: `No matching ${input.method} record was found.`,
        providerReference,
      };
    }

    throwForProviderError(response, payload, [
      input.identifier,
      input.selfieImage,
      image,
      this.appId,
      this.secretKey,
    ]);

    if (isRecord(payload) && typeof payload.verification_status === "string") {
      switch (payload.verification_status.trim().toLowerCase()) {
        case "ongoing":
        case "pending":
          return {
            status: "PENDING",
            failureReason: null,
            providerReference,
          };
        case "failed":
        case "abandoned":
          return {
            status: "FAILED",
            failureReason:
              "The provider reported that identity verification failed.",
            providerReference,
          };
      }
    }

    const entity = getEntity(payload);
    if (!entity) {
      return {
        status: "FAILED",
        failureReason: "The provider returned an invalid identity response.",
        providerReference,
      };
    }

    const selfieVerification = entity.selfie_verification;
    if (
      !isRecord(selfieVerification) ||
      typeof selfieVerification.match !== "boolean"
    ) {
      return {
        status: "FAILED",
        failureReason: "The provider did not return a selfie-match result.",
        providerReference,
      };
    }

    return {
      status: selfieVerification.match ? "VERIFIED" : "FAILED",
      failureReason: selfieVerification.match
        ? null
        : `The selfie did not match the ${input.method} identity photo.`,
      providerReference,
    };
  }

  private async verifyInternationalDocument(
    input: Extract<IdentityVerificationInput, { documentImage: string }>,
  ): Promise<IdentityVerificationResult> {
    const documentImage = stripImageDataUrl(input.documentImage);
    const selfieImage = stripImageDataUrl(input.selfieImage);
    const sensitiveValues = [
      input.documentImage,
      documentImage,
      input.selfieImage,
      selfieImage,
      this.appId,
      this.secretKey,
    ];
    const analysis = await requestDojah({
      appId: this.appId,
      secretKey: this.secretKey,
      baseUrl: this.baseUrl,
      path: "/api/v1/document/analysis",
      body: {
        input_type: "base64",
        imagefrontside: documentImage,
        document_type:
          input.method === "PASSPORT" ? "PASSPORT" : "DRIVING_LICENSE",
      },
    });

    if ([400, 404, 422].includes(analysis.response.status)) {
      return {
        status: "FAILED",
        failureReason: "The uploaded identity document could not be verified.",
        providerReference: getProviderReference(
          analysis.payload,
          analysis.response,
        ),
      };
    }
    throwForProviderError(
      analysis.response,
      analysis.payload,
      sensitiveValues,
    );

    const entity = getEntity(analysis.payload);
    const status = entity?.status;
    const detectedType = entity?.document_type;
    if (!entity || !isRecord(status) || !isRecord(detectedType)) {
      throw new IdentityVerificationProviderError(
        "Dojah returned an invalid document analysis response",
      );
    }

    const documentName =
      typeof detectedType.document_name === "string"
        ? detectedType.document_name.toLowerCase()
        : "";
    const expectedType =
      input.method === "PASSPORT"
        ? documentName.includes("passport")
        : /\b(?:driving|driver(?:['’]?s)?) licen[cs]e\b/.test(documentName);
    if (
      status.overall_status !== 1 ||
      status.document_type !== "Yes" ||
      !expectedType
    ) {
      return {
        status: "FAILED",
        failureReason:
          "The uploaded document is invalid or does not match the selected type.",
        providerReference: getProviderReference(
          analysis.payload,
          analysis.response,
        ),
      };
    }

    if (!(await this.checkLiveness(input.selfieImage))) {
      return {
        status: "FAILED",
        failureReason: "The selfie liveness check did not pass.",
        providerReference: getProviderReference(
          analysis.payload,
          analysis.response,
        ),
      };
    }

    const comparison = await requestDojah({
      appId: this.appId,
      secretKey: this.secretKey,
      baseUrl: this.baseUrl,
      path: "/api/v1/face/compare/document",
      body: {
        face: { image: selfieImage, image_type: "base64" },
        document: { image: documentImage, image_type: "base64" },
      },
    });
    throwForProviderError(
      comparison.response,
      comparison.payload,
      sensitiveValues,
    );

    const faceResult = getEntity(comparison.payload)?.selfie;
    if (!isRecord(faceResult) || typeof faceResult.match !== "boolean") {
      throw new IdentityVerificationProviderError(
        "Dojah returned an invalid document face-match response",
      );
    }

    return {
      status: faceResult.match ? "VERIFIED" : "FAILED",
      failureReason: faceResult.match
        ? null
        : "The selfie did not match the photo on the uploaded document.",
      providerReference:
        getProviderReference(comparison.payload, comparison.response) ??
        getProviderReference(analysis.payload, analysis.response),
      verifiedIdentifier: getDocumentIdentifier(entity),
    };
  }
}
