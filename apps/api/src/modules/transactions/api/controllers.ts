import type { RequestHandler } from "express";
import { HttpError } from "../../../core/http/error-handler.js";
import { transactionService } from "./dependencies.js";
import {
  transactionHistoryQuerySchema,
  transactionIdSchema,
} from "./validation.js";

const getAuthenticatedUserId = (userId?: string): string => {
  if (!userId) {
    throw new HttpError(401, "Authentication required");
  }

  return userId;
};

const getTransactionId = (value: string | string[]): string =>
  transactionIdSchema.parse(value);

export const listTransactionsController: RequestHandler = async (req, res) => {
  const userId = getAuthenticatedUserId(req.user?.id);
  const filters = transactionHistoryQuerySchema.parse(req.query);

  res.json(await transactionService.list(userId, filters));
};

export const getTransactionController: RequestHandler = async (req, res) => {
  const userId = getAuthenticatedUserId(req.user?.id);
  const transactionId = getTransactionId(req.params.id);
  const transaction = await transactionService.get(userId, transactionId);

  res.json({ transaction });
};
