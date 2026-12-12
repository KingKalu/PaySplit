import type { RequestHandler } from "express";
import { z } from "zod";
import { HttpError } from "../../../core/http/error-handler.js";
import { IdentityVerificationProviderError } from "../../../shared/domain/identity-verification-provider.js";
import { kycService } from "./dependencies.js";

const submitIdentitySchema = z
  .object({
    method: z.enum(["BVN", "NIN"]),
    identifier: z
      .string()
      .trim()
      .regex(/^\d{11}$/, "Must be 11 digits"),
    selfieImage: z
      .string()
      .trim()
      .min(1)
      .max(7_000_000)
      .refine((value) => {
        const base64 = value
          .replace(/^data:image\/(?:jpeg|png|webp);base64,/i, "")
          .trim();

        return (
          /^[A-Za-z0-9+/]*={0,2}$/.test(base64) &&
          base64.length > 0 &&
          base64.length % 4 !== 1 &&
          (!base64.includes("=") || base64.length % 4 === 0)
        );
      }, "Must be a base64-encoded selfie image"),
  })
  .strict();

const getAuthenticatedUserId = (userId?: string): string => {
  if (!userId) {
    throw new HttpError(401, "Authentication required");
  }

  return userId;
};

export const submitKycController: RequestHandler = async (req, res) => {
  const userId = getAuthenticatedUserId(req.user?.id);
  const { method, identifier, selfieImage } = submitIdentitySchema.parse(
    req.body,
  );

  try {
    const verification = await kycService.submitIdentity(
      userId,
      method,
      identifier,
      selfieImage,
    );
    const {
      identifierFingerprint: _identifierFingerprint,
      ...publicVerification
    } = verification;
    res.status(201).json({ verification: publicVerification });
  } catch (error) {
    if (error instanceof IdentityVerificationProviderError) {
      console.error("KYC provider request failed", {
        method,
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
