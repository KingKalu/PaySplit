import type { RequestHandler } from "express";
import { z } from "zod";
import { adminService } from "./dependencies.js";

const listUsersQuerySchema = z.object({
  search: z.string().trim().max(100).default(""),
  verification: z.enum(["all", "verified", "unverified"]).default("all"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});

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
