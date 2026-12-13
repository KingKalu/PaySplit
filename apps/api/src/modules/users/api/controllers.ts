import type { RequestHandler } from "express";
import { z } from "zod";
import { HttpError } from "../../../core/http/error-handler.js";
import { userProfileService } from "./dependencies.js";

const updateProfileSchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    country: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{2}$/, "Country must be a two-letter ISO country code")
      .nullable()
      .optional(),
    phoneNumber: z.string().trim().min(1).max(32).nullable().optional(),
    image: z.url().max(2048).nullable().optional(),
    expectedSalaryDay: z.number().int().min(1).max(31).nullable().optional(),
    salaryEmployer: z.string().trim().min(1).max(100).nullable().optional(),
    monthlySalaryAmount: z
      .string()
      .trim()
      .regex(/^\d{1,17}(?:\.\d{1,2})?$/, "Salary must be a positive amount")
      .refine((value) => Number(value) > 0, "Salary must be a positive amount")
      .nullable()
      .optional(),
    bio: z.string().trim().max(500).nullable().optional(),
  })
  .strict()
  .refine((profile) => Object.keys(profile).length > 0, {
    message: "At least one profile field must be provided",
  });

const getAuthenticatedUserId = (userId?: string): string => {
  if (!userId) {
    throw new HttpError(401, "Authentication required");
  }

  return userId;
};

export const getProfileController: RequestHandler = async (req, res) => {
  const userId = getAuthenticatedUserId(req.user?.id);
  const profile = await userProfileService.getProfile(userId);

  if (!profile) {
    throw new HttpError(404, "User profile not found");
  }

  res.json({ user: profile });
};

export const updateProfileController: RequestHandler = async (req, res) => {
  const userId = getAuthenticatedUserId(req.user?.id);
  const update = updateProfileSchema.parse(req.body);
  const profile = await userProfileService.updateProfile(userId, update);

  res.json({ user: profile });
};
