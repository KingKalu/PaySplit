import type { RequestHandler } from "express";
import type { Request } from "express";
import { HttpError } from "../../../core/http/error-handler.js";
import { dashboardService } from "./dependencies.js";
import {
  dashboardPeriodQuerySchema,
  recentLimitQuerySchema,
} from "./validation.js";

const getPeriod = (query: unknown) => {
  const parsed = dashboardPeriodQuerySchema.parse(query);
  if (parsed.startDate && parsed.endDate) {
    return {
      startDate: `${parsed.startDate}T00:00:00.000Z`,
      endDate: `${parsed.endDate}T23:59:59.999Z`,
    };
  }

  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const end = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59, 999),
  );
  return {
    startDate: (parsed.startDate
      ? `${parsed.startDate}T00:00:00.000Z`
      : start.toISOString()),
    endDate: (parsed.endDate
      ? `${parsed.endDate}T23:59:59.999Z`
      : end.toISOString()),
  };
};

const getUserId = (req: Request): string => {
  if (!req.user) {
    throw new HttpError(401, "Authentication required");
  }
  return req.user.id;
};

export const getSalaryAccountSummaryController: RequestHandler = async (
  req,
  res,
) => {
  res.json({
    salaryAccount:
      await dashboardService.getSalaryAccount(getUserId(req)),
  });
};

export const getSalarySummaryController: RequestHandler = async (req, res) => {
  res.json({
    salary: await dashboardService.getSalary(getUserId(req), getPeriod(req.query)),
  });
};

export const getAllocationSummaryController: RequestHandler = async (
  req,
  res,
) => {
  res.json({
    allocation:
      await dashboardService.getAllocation(getUserId(req), getPeriod(req.query)),
  });
};

export const getWalletSummaryController: RequestHandler = async (req, res) => {
  res.json({
    wallet: await dashboardService.getWallet(getUserId(req)),
  });
};

export const getRemainingSalaryController: RequestHandler = async (
  req,
  res,
) => {
  res.json({
    remainingSalary:
      await dashboardService.getRemainingSalary(getUserId(req)),
  });
};

export const getRecentTransactionsController: RequestHandler = async (
  req,
  res,
) => {
  const { limit } = recentLimitQuerySchema.parse(req.query);
  res.json({
    recentTransactions:
      await dashboardService.getRecentTransactions(getUserId(req), limit),
  });
};

export const getDashboardController: RequestHandler = async (req, res) => {
  const { limit } = recentLimitQuerySchema.parse(
    req.query.limit ? { limit: req.query.limit } : {},
  );
  const period = getPeriod({
    ...(typeof req.query.startDate === "string"
      ? { startDate: req.query.startDate }
      : {}),
    ...(typeof req.query.endDate === "string"
      ? { endDate: req.query.endDate }
      : {}),
  });
  const userId = getUserId(req);
  res.json(
    await dashboardService.getAggregate(userId, period, limit),
  );
};
