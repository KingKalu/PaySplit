import type { RequestHandler } from "express";
import { z } from "zod";
import { HttpError } from "../../../core/http/error-handler.js";
import {
  IdentityVerificationProviderError,
  IdentityVerificationWebhookError,
} from "../../../shared/domain/identity-verification-provider.js";
import { kycService } from "./dependencies.js";

const submitIdentitySchema = z
  .object({
    method: z.enum(["BVN", "NIN"]),
    identifier: z
      .string()
      .trim()
      .regex(/^\d{11}$/, "Must be 11 digits"),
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
  const { method, identifier } = submitIdentitySchema.parse(req.body);

  try {
    const verification = await kycService.submitIdentity(
      userId,
      method,
      identifier,
    );
    res.status(201).json({ verification });
  } catch (error) {
    if (error instanceof IdentityVerificationProviderError) {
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
    method: verification?.method ?? null,
    verifiedAt: verification?.verifiedAt ?? null,
    updatedAt: verification?.updatedAt ?? null,
  });
};

export const receiveKycWebhookController: RequestHandler = async (req, res) => {
  if (!Buffer.isBuffer(req.body)) {
    throw new HttpError(400, "Expected a JSON webhook body");
  }

  try {
    const matched = await kycService.processWebhook(
      req.body,
      req.get("x-dojah-signature"),
    );
    res.status(200).json({ received: true, matched });
  } catch (error) {
    if (error instanceof IdentityVerificationWebhookError) {
      throw new HttpError(error.status, error.message);
    }

    throw error;
  }
};
