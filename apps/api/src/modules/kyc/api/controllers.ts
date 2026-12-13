import type { RequestHandler } from "express";
import { z } from "zod";
import { HttpError } from "../../../core/http/error-handler.js";
import { IdentityVerificationProviderError } from "../../../shared/domain/identity-verification-provider.js";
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
      identifier: z.string().trim().regex(/^\d{11}$/, "Must be 11 digits"),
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

const getAuthenticatedUserId = (userId?: string): string => {
  if (!userId) {
    throw new HttpError(401, "Authentication required");
  }

  return userId;
};

export const submitKycController: RequestHandler = async (req, res) => {
  const userId = getAuthenticatedUserId(req.user?.id);
  const input = submitIdentitySchema.parse(req.body);

  try {
    const verification = await kycService.submitIdentity(userId, input);
    const {
      identifierFingerprint: _identifierFingerprint,
      ...publicVerification
    } = verification;
    res.status(201).json({ verification: publicVerification });
  } catch (error) {
    if (error instanceof IdentityVerificationProviderError) {
      console.error("KYC provider request failed", {
        method: input.method,
        reason: error.message,
      });
      throw new HttpError(502, "Identity verification provider is unavailable");
    }

    throw error;
  }
};

export const getKycStatusController: RequestHandler = async (req, res) => {
  const userId = getAuthenticatedUserId(req.user?.id);
  const verification = await kycService.getLatestStatus(userId);

  res.json({
    status: verification?.status ?? "NOT_SUBMITTED",
    failureReason: verification?.failureReason ?? null,
    method: verification?.method ?? null,
    verifiedAt: verification?.verifiedAt ?? null,
    updatedAt: verification?.updatedAt ?? null,
  });
};
