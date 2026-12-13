import type { RequestHandler } from "express";
import { z } from "zod";
import { HttpError } from "../../../core/http/error-handler.js";
import { settings } from "../../../core/settings.js";
import { IdentityVerificationProviderError } from "../../../shared/domain/identity-verification-provider.js";
import { PaymentProviderError } from "../../../shared/domain/payment-provider.js";
import { kycService } from "./dependencies.js";

const isBase64Image = (
  value: string,
  allowedMimeTypes: readonly string[],
): boolean => {
  const dataUrl = /^data:image\/([a-z0-9.+-]+);base64,/i;
  const match = dataUrl.exec(value);
  if (
    value.startsWith("data:") &&
    (!match || !allowedMimeTypes.includes(match[1].toLowerCase()))
  ) {
    return false;
  }

  const base64 = value.replace(dataUrl, "").trim();
  return (
    /^[A-Za-z0-9+/]*={0,2}$/.test(base64) &&
    base64.length > 0 &&
    base64.length % 4 !== 1 &&
    (!base64.includes("=") || base64.length % 4 === 0)
  );
};

const selfieImageSchema = z
  .string()
  .trim()
  .min(1)
  .max(7_000_000)
  .refine(
    (value) => isBase64Image(value, ["jpeg", "png", "webp"]),
    "Must be a base64-encoded selfie image",
  );

const documentImageSchema = z
  .string()
  .trim()
  .min(1)
  .max(2_800_000)
  .refine(
    (value) => isBase64Image(value, ["jpeg", "png"]),
    "Must be a base64-encoded JPEG or PNG document image",
  );

const submitIdentitySchema = z.discriminatedUnion("method", [
  z
    .object({
      method: z.enum(["BVN", "NIN"]),
      identifier: z
        .string()
        .trim()
        .regex(/^\d{11}$/, "Must be 11 digits"),
      selfieImage: selfieImageSchema,
    })
    .strict(),
  z
    .object({
      method: z.enum(["PASSPORT", "DRIVING_LICENSE"]),
      documentImage: documentImageSchema,
      selfieImage: selfieImageSchema,
    })
    .strict(),
]);

const submitSalaryAccountIdentitySchema = z
  .object({
    method: z.enum(["BVN", "NIN"]),
    identifier: z
      .string()
      .trim()
      .regex(/^\d{11}$/, "Must be 11 digits"),
    selfieImage: selfieImageSchema,
  })
  .strict();

const getAuthenticatedUserId = (userId?: string): string => {
  if (!userId) {
    throw new HttpError(401, "Authentication required");
  }

  return userId;
};

export const submitKycController: RequestHandler = async (req, res) => {
  const user = req.user;
  const userId = getAuthenticatedUserId(user?.id);
  if (!user) {
    throw new HttpError(401, "Authentication required");
  }
  const input = submitIdentitySchema.parse(req.body);

  try {
    const submission = await kycService.submitIdentity(user, input);
    const {
      identifierFingerprint: _identifierFingerprint,
      ...publicVerification
    } = submission.verification;
    if (submission.provisioningProviderError) {
      console.error("Salary account provisioning failed after KYC approval", {
        providerCode: submission.provisioningProviderError.providerCode,
        reason: submission.provisioningProviderError.message,
        userId,
      });
    }
    res.status(201).json({
      verification: publicVerification,
      salaryAccountProvisioningStatus:
        submission.salaryAccountProvisioningStatus,
    });
  } catch (error) {
    if (error instanceof IdentityVerificationProviderError) {
      console.error("KYC provider request failed", {
        method: input.method,
        reason: error.message,
      });
      throw new HttpError(502, "Identity verification provider is unavailable");
    }
    if (error instanceof PaymentProviderError) {
      console.error("Salary account provisioning failed after KYC approval", {
        providerCode: error.providerCode,
        reason: error.message,
        userId,
      });
      throw new HttpError(502, "Salary account provider is unavailable");
    }

    throw error;
  }
};

export const submitSalaryAccountIdentityController: RequestHandler = async (
  req,
  res,
) => {
  const user = req.user;
  const userId = getAuthenticatedUserId(user?.id);
  if (!user) {
    throw new HttpError(401, "Authentication required");
  }
  const input = submitSalaryAccountIdentitySchema.parse(req.body);

  try {
    const submission = await kycService.submitSalaryAccountIdentity(
      user,
      input,
    );
    const {
      identifierFingerprint: _identifierFingerprint,
      ...publicVerification
    } = submission.verification;
    if (submission.provisioningProviderError) {
      console.error(
        "Salary account provisioning failed after supplementary identity approval",
        {
          providerCode: submission.provisioningProviderError.providerCode,
          reason: submission.provisioningProviderError.message,
          userId,
        },
      );
    }
    res.status(201).json({
      verification: publicVerification,
      salaryAccountProvisioningStatus:
        submission.salaryAccountProvisioningStatus,
    });
  } catch (error) {
    if (error instanceof IdentityVerificationProviderError) {
      console.error("Supplementary identity provider request failed", {
        method: input.method,
        reason: error.message,
        userId,
      });
      throw new HttpError(502, "Identity verification provider is unavailable");
    }
    if (error instanceof PaymentProviderError) {
      console.error(
        "Salary account provisioning failed after supplementary identity approval",
        {
          providerCode: error.providerCode,
          reason: error.message,
          userId,
        },
      );
      throw new HttpError(502, "Salary account provider is unavailable");
    }

    throw error;
  }
};

export const getKycStatusController: RequestHandler = async (req, res) => {
  const userId = getAuthenticatedUserId(req.user?.id);
  const [verification, salaryAccountIdentityVerification] = await Promise.all([
    kycService.getLatestStatus(userId),
    kycService.getLatestSalaryAccountIdentityStatus(userId),
  ]);
  const publicSalaryAccountIdentityVerification =
    salaryAccountIdentityVerification
      ? {
          method: salaryAccountIdentityVerification.method,
          status: salaryAccountIdentityVerification.status,
          failureReason: salaryAccountIdentityVerification.failureReason,
          verifiedAt: salaryAccountIdentityVerification.verifiedAt,
          updatedAt: salaryAccountIdentityVerification.updatedAt,
        }
      : null;
  const isDojahSandbox =
    settings.kycProvider === "dojah" &&
    /^https?:\/\/sandbox\.dojah\.io(?:\/|$)/i.test(settings.dojahBaseUrl);

  res.json({
    status: verification?.status ?? "NOT_SUBMITTED",
    failureReason: verification?.failureReason ?? null,
    method: verification?.method ?? null,
    verifiedAt: verification?.verifiedAt ?? null,
    updatedAt: verification?.updatedAt ?? null,
    salaryAccountIdentityVerification: publicSalaryAccountIdentityVerification,
    sandboxTestIdentifiers: isDojahSandbox
      ? { BVN: "22222222222", NIN: "70123456789" }
      : null,
  });
};
