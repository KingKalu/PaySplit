import { type RequestHandler, type Response as ExpressResponse } from "express";
import { z } from "zod";
import type { LoginCommand, SignUpCommand } from "../application/commands.js";
import { getAuthHeaders } from "../../../core/http/authentication.js";
import { authService } from "./dependencies.js";

const strongPasswordSchema = z
  .string()
  .min(12, "Password must be at least 12 characters")
  .regex(/[a-z]/, "Password must contain a lowercase letter")
  .regex(/[A-Z]/, "Password must contain an uppercase letter")
  .regex(/\d/, "Password must contain a number")
  .regex(/[^A-Za-z0-9]/, "Password must contain a special character")
  .max(128, "Password must be at most 128 characters");

const signUpSchema = z.object({
  name: z.string().trim().min(1, "Name is required"),
  email: z.email(),
  password: strongPasswordSchema,
});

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
  const command = signUpSchema.parse(req.body);
  await forwardAuthResponse(await authService.signUp(command), res);
};

export const signOutController: RequestHandler = async (req, res) => {
  await forwardAuthResponse(await authService.logout(getAuthHeaders(req)), res);
};

const resendVerificationSchema = z.object({
  email: z.email(),
  callbackURL: z.string().optional(),
});

export const resendVerificationController: RequestHandler = async (
  req,
  res,
) => {
  const { email, callbackURL } = resendVerificationSchema.parse(req.body);
  await forwardAuthResponse(
    await authService.resendVerificationEmail(email, callbackURL),
    res,
  );
};

const verifyEmailQuerySchema = z.object({
  token: z.string().min(1),
  callbackURL: z.string().optional(),
});

export const verifyEmailController: RequestHandler = async (req, res) => {
  const { token, callbackURL } = verifyEmailQuerySchema.parse(req.query);
  await forwardAuthResponse(
    await authService.verifyEmail(token, callbackURL),
    res,
  );
};

export const currentUserController: RequestHandler = (_req, res) => {
  res.json({ user: res.locals.currentUser });
};
