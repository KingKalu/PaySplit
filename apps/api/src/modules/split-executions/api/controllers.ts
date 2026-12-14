import type { RequestHandler } from "express";
import { z } from "zod";
import { HttpError } from "../../../core/http/error-handler.js";
import { splitExecutionService } from "./dependencies.js";
import {
  runNowSchema,
  splitExecutionHistoryQuerySchema,
  splitExecutionIdSchema,
} from "./validation.js";

const getAuthenticatedUserId = (userId?: string): string => {
  if (!userId) {
    throw new HttpError(401, "Authentication required");
  }
  return userId;
};

const getExecutionId = (executionId: string | string[]): string =>
  splitExecutionIdSchema.parse(executionId);

export const runSplitNowController: RequestHandler = async (req, res) => {
  const userId = getAuthenticatedUserId(req.user?.id);
  const input = runNowSchema.parse(req.body);
  const execution = await splitExecutionService.runNow(
    userId,
    input.idempotencyKey,
  );
  res.status(202).json({ execution });
};

export const listSplitExecutionsController: RequestHandler = async (
  req,
  res,
) => {
  const userId = getAuthenticatedUserId(req.user?.id);
  const query = splitExecutionHistoryQuerySchema.parse(req.query);
  res.json({
    ...(await splitExecutionService.list(userId, query.page, query.limit)),
  });
};

export const getSplitExecutionController: RequestHandler = async (req, res) => {
  const userId = getAuthenticatedUserId(req.user?.id);
  res.json({
    execution: await splitExecutionService.get(
      userId,
      getExecutionId(req.params.id),
    ),
  });
};
