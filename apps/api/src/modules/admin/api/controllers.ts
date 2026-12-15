import type { RequestHandler } from "express";
import { z } from "zod";
import { adminService } from "./dependencies.js";
import { HttpError } from "../../../core/http/error-handler.js";

const listUsersQuerySchema = z.object({
  search: z.string().trim().max(100).default(""),
  verification: z.enum(["all", "verified", "unverified"]).default("all"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});

const userTransactionsQuerySchema = z
  .object({
    search: z.string().trim().max(100).default(""),
    destinationType: z.enum(["ALL", "WALLET", "BENEFICIARY"]).default("ALL"),
    page: z.coerce.number().int().min(1).max(1_000_000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
  })
  .strict();

const salaryPaymentsQuerySchema = z
  .object({
    userId: z.uuid().optional(),
    search: z.string().trim().max(100).optional(),
    startDate: z.iso.date().optional(),
    endDate: z.iso.date().optional(),
    page: z.coerce.number().int().min(1).max(1_000_000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(25),
  })
  .strict()
  .refine(
    ({ startDate, endDate }) => !startDate || !endDate || startDate <= endDate,
    {
      message: "startDate must be on or before endDate",
      path: ["endDate"],
    },
  );

const getAdminId = (userId?: string): string => {
  if (!userId) throw new HttpError(401, "Authentication required");
  return userId;
};

export const getAdminOverviewController: RequestHandler = async (_req, res) => {
  res.json(await adminService.getOverview());
};

export const listAdminUsersController: RequestHandler = async (req, res) => {
  const query = listUsersQuerySchema.parse(req.query);
  res.json(await adminService.listUsers(query));
};

export const getAdminUserDetailsController: RequestHandler = async (
  req,
  res,
) => {
  const { userId } = z.object({ userId: z.uuid() }).parse(req.params);
  res.json(await adminService.getUserDetails(userId));
};

export const listAdminUserTransactionsController: RequestHandler = async (
  req,
  res,
) => {
  const { userId } = z.object({ userId: z.uuid() }).parse(req.params);
  const query = userTransactionsQuerySchema.parse(req.query);
  res.json(await adminService.listUserTransactions(userId, query));
};

export const listAdminSalaryPaymentsController: RequestHandler = async (
  req,
  res,
) => {
  const query = salaryPaymentsQuerySchema.parse(req.query);
  res.json(await adminService.listSalaryPayments(query));
};

export const getAdminSplitExecutionController: RequestHandler = async (
  req,
  res,
) => {
  const { userId, executionId } = z
    .object({ userId: z.uuid(), executionId: z.uuid() })
    .parse(req.params);
  res.json({
    execution: await adminService.getSplitExecution(userId, executionId),
  });
};

export const getAdminProfileController: RequestHandler = async (req, res) => {
  res.json({
    profile: await adminService.getProfile(getAdminId(req.user?.id)),
  });
};

const updateAdminProfileSchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    phoneNumber: z.string().trim().min(1).max(32).nullable().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one profile field is required",
  });

export const updateAdminProfileController: RequestHandler = async (
  req,
  res,
) => {
  const update = updateAdminProfileSchema.parse(req.body);
  res.json({
    profile: await adminService.updateProfile(getAdminId(req.user?.id), update),
  });
};
