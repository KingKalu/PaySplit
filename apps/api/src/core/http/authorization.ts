import type { RequestHandler } from "express";
import { HttpError } from "./error-handler.js";
import type { UserRole } from "./authentication.js";

export const authorizeRoles = (
  requiredRole: UserRole,
  ...additionalRoles: UserRole[]
): RequestHandler => {
  const allowedRoles = new Set([requiredRole, ...additionalRoles]);

  return (req, _res, next) => {
    if (!req.user) {
      next(new HttpError(401, "Authentication required"));
      return;
    }

    if (!allowedRoles.has(req.user.role)) {
      next(new HttpError(403, "Insufficient permissions"));
      return;
    }

    next();
  };
};
