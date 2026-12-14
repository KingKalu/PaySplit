import type { RequestHandler } from "express";
import { z } from "zod";
import { HttpError } from "../../../core/http/error-handler.js";
import { walletService } from "./dependencies.js";
import { createWalletSchema, updateWalletSchema } from "./validation.js";

const getAuthenticatedUserId = (userId?: string): string => {
  if (!userId) {
    throw new HttpError(401, "Authentication required");
  }

  return userId;
};

const getWalletId = (walletId: string | string[]): string =>
  z.uuid().parse(walletId);

export const createWalletController: RequestHandler = async (req, res) => {
  const userId = getAuthenticatedUserId(req.user?.id);
  const wallet = createWalletSchema.parse(req.body);

  res.status(201).json({
    wallet: await walletService.create(userId, wallet),
  });
};

export const listWalletsController: RequestHandler = async (req, res) => {
  const userId = getAuthenticatedUserId(req.user?.id);
  const wallets = await walletService.list(userId);

  res.json({ wallets });
};

export const getWalletController: RequestHandler = async (req, res) => {
  const userId = getAuthenticatedUserId(req.user?.id);
  const details = await walletService.getDetails(
    userId,
    getWalletId(req.params.id),
  );

  res.json(details);
};

export const updateWalletController: RequestHandler = async (req, res) => {
  const userId = getAuthenticatedUserId(req.user?.id);
  const update = updateWalletSchema.parse(req.body);
  const wallet = await walletService.update(
    userId,
    getWalletId(req.params.id),
    update,
  );

  res.json({ wallet });
};

export const deleteWalletController: RequestHandler = async (req, res) => {
  const userId = getAuthenticatedUserId(req.user?.id);

  await walletService.delete(userId, getWalletId(req.params.id));
  res.status(204).end();
};
