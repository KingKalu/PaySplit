import type { RequestHandler } from "express";
import { z } from "zod";
import { HttpError } from "../../../core/http/error-handler.js";
import { splitRuleService } from "./dependencies.js";
import { createSplitRuleSchema, updateSplitRuleSchema } from "./validation.js";

const splitRuleIdSchema = z.uuid();
const destinationTypeSchema = z.enum(["WALLET", "BENEFICIARY"]);

const getAuthenticatedUserId = (userId?: string): string => {
  if (!userId) {
    throw new HttpError(401, "Authentication required");
  }

  return userId;
};

const getSplitRuleId = (ruleId: string | string[]): string =>
  splitRuleIdSchema.parse(ruleId);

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

export const getSplitRuleController: RequestHandler = async (req, res) => {
  const userId = getAuthenticatedUserId(req.user?.id);

  res.json({
    rule: await splitRuleService.get(userId, getSplitRuleId(req.params.id)),
  });
};

export const getSplitRuleForDestinationController: RequestHandler = async (
  req,
  res,
) => {
  const userId = getAuthenticatedUserId(req.user?.id);
  const destinationType = destinationTypeSchema.parse(
    req.params.destinationType,
  );
  const destinationId = splitRuleIdSchema.parse(req.params.destinationId);

  res.json({
    rule: await splitRuleService.getForDestination(
      userId,
      destinationType,
      destinationId,
    ),
  });
};

export const updateSplitRuleController: RequestHandler = async (req, res) => {
  const userId = getAuthenticatedUserId(req.user?.id);
  const input = updateSplitRuleSchema.parse(req.body);

  res.json({
    rule: await splitRuleService.update(
      userId,
      getSplitRuleId(req.params.id),
      input,
    ),
  });
};

export const pauseSplitRuleController: RequestHandler = async (req, res) => {
  const userId = getAuthenticatedUserId(req.user?.id);

  res.json({
    rule: await splitRuleService.pause(userId, getSplitRuleId(req.params.id)),
  });
};

export const resumeSplitRuleController: RequestHandler = async (req, res) => {
  const userId = getAuthenticatedUserId(req.user?.id);

  res.json({
    rule: await splitRuleService.resume(userId, getSplitRuleId(req.params.id)),
  });
};

export const activateSplitRuleController: RequestHandler = async (req, res) => {
  const userId = getAuthenticatedUserId(req.user?.id);

  res.json({
    rule: await splitRuleService.activate(
      userId,
      getSplitRuleId(req.params.id),
    ),
  });
};

export const deleteSplitRuleController: RequestHandler = async (req, res) => {
  const userId = getAuthenticatedUserId(req.user?.id);

  await splitRuleService.delete(userId, getSplitRuleId(req.params.id));
  res.status(204).end();
};
