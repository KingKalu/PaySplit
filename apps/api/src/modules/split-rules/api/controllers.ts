import type { RequestHandler } from "express";
import { HttpError } from "../../../core/http/error-handler.js";
import { splitRuleService } from "./dependencies.js";
import { createSplitRuleSchema } from "./validation.js";

const getAuthenticatedUserId = (userId?: string): string => {
  if (!userId) {
    throw new HttpError(401, "Authentication required");
  }

  return userId;
};

export const createSplitRuleController: RequestHandler = async (req, res) => {
  const userId = getAuthenticatedUserId(req.user?.id);
  const input = createSplitRuleSchema.parse(req.body);

  res.status(201).json({
    rule: await splitRuleService.create(userId, input),
  });
};

export const listSplitRulesController: RequestHandler = async (req, res) => {
  const userId = getAuthenticatedUserId(req.user?.id);

  res.json({ rules: await splitRuleService.list(userId) });
};
