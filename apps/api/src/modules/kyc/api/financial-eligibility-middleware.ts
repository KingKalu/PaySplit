import type { RequestHandler } from "express";
import { HttpError } from "../../../core/http/error-handler.js";
import type { KycRepository } from "../domain/interfaces.js";

export const createFinancialEligibilityMiddleware = (
  kycRepository: Pick<KycRepository, "findLatestByUserId">,
): RequestHandler => {
  return async (req, _res, next) => {
    const user = req.user;
    if (!user) {
      next(new HttpError(401, "Authentication required"));
      return;
    }

    if (!user.emailVerified) {
      next(
        new HttpError(
          403,
          "Email verification is required before financial operations",
        ),
      );
      return;
    }

    try {
      const latestVerification = await kycRepository.findLatestByUserId(
        user.id,
      );
      if (latestVerification?.status !== "VERIFIED") {
        next(
          new HttpError(
            403,
            "KYC verification is required before financial operations",
          ),
        );
        return;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};
