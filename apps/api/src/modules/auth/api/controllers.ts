import { type RequestHandler, type Response as ExpressResponse } from "express";
import type { LoginCommand, SignUpCommand } from "../application/commands.js";
import { authService } from "./dependencies.js";

const forwardAuthResponse = async (
  response: globalThis.Response,
  res: ExpressResponse,
): Promise<void> => {
  response.headers.forEach((value, name) => {
    if (name !== "set-cookie") {
      res.setHeader(name, value);
    }
  });

  const cookies = response.headers.getSetCookie();
  if (cookies.length > 0) {
    res.setHeader("set-cookie", cookies);
  }

  res.status(response.status).send(Buffer.from(await response.arrayBuffer()));
};

export const signInController: RequestHandler<
  Record<string, string>,
  unknown,
  LoginCommand
> = async (req, res) => {
  await forwardAuthResponse(await authService.login(req.body), res);
};

export const signUpController: RequestHandler<
  Record<string, string>,
  unknown,
  SignUpCommand
> = async (req, res) => {
  await forwardAuthResponse(await authService.signUp(req.body), res);
};

export const currentUserController: RequestHandler = (_req, res) => {
  res.json({ user: res.locals.currentUser });
};
