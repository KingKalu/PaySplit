import type { Request, RequestHandler } from "express";
import { z } from "zod";
import { HttpError } from "./error-handler.js";
import type { IAuthProvider } from "../../shared/domain/interfaces.js";

const authenticatedUserSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  emailVerified: z.boolean(),
  role: z.enum(["CUSTOMER", "ADMIN"]),
  image: z.string().nullable().optional(),
  phoneNumber: z.string().nullable().optional(),
});

const sessionResponseSchema = z.object({
  session: z.object({ id: z.string() }).passthrough().nullable(),
  user: authenticatedUserSchema.nullable(),
});

export type AuthenticatedUser = z.infer<typeof authenticatedUserSchema>;
export type UserRole = AuthenticatedUser["role"];

type AuthenticationContext = {
  sessionId: string;
  user: AuthenticatedUser;
};

declare global {
  namespace Express {
    interface Request {
      auth?: AuthenticationContext;
      user?: AuthenticatedUser;
    }

    interface Locals {
      currentUser?: AuthenticatedUser;
    }
  }
}

const getCredentialHeaders = (req: Request): Headers => {
  const headers = new Headers();
  const cookie = req.get("cookie");
  const authorization = req.get("authorization");

  if (cookie) {
    headers.set("cookie", cookie);
  }
  if (authorization) {
    headers.set("authorization", authorization);
  }

  return headers;
};

export const authenticate = (authProvider: IAuthProvider): RequestHandler => {
  return async (req, _res, next) => {
    try {
      const response = await authProvider.getSession(getCredentialHeaders(req));

      if (response.status === 401 || response.status === 403) {
        next(new HttpError(401, "Authentication required"));
        return;
      }

      if (!response.ok) {
        next(new HttpError(502, "Authentication provider request failed"));
        return;
      }

      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        next(
          new HttpError(502, "Authentication provider returned invalid JSON"),
        );
        return;
      }

      if (payload === null) {
        next(new HttpError(401, "Authentication required"));
        return;
      }

      const result = sessionResponseSchema.safeParse(payload);
      if (!result.success) {
        next(
          new HttpError(
            502,
            "Authentication provider returned an invalid session",
          ),
        );
        return;
      }

      if (!result.data.session || !result.data.user) {
        next(new HttpError(401, "Authentication required"));
        return;
      }

      req.auth = {
        sessionId: result.data.session.id,
        user: result.data.user,
      };
      next();
    } catch (error) {
      next(error);
    }
  };
};

export const currentUser: RequestHandler = (req, res, next) => {
  if (!req.auth) {
    next(new HttpError(401, "Authentication required"));
    return;
  }

  req.user = req.auth.user;
  res.locals.currentUser = req.auth.user;
  next();
};
