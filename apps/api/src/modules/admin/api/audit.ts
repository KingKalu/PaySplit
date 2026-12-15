import type { RequestHandler } from "express";
import { prisma } from "../../../core/prisma.js";

export const auditAdminRequest: RequestHandler = (req, res, next) => {
  const actorUserId = req.user?.id;
  if (!actorUserId) {
    next();
    return;
  }

  res.on("finish", () => {
    void prisma.adminAuditLog
      .create({
        data: {
          actorUserId,
          action: `${req.method} ${req.baseUrl}${req.path}`.slice(0, 100),
          path: `${req.baseUrl}${req.path}`.slice(0, 500),
          method: req.method,
          statusCode: res.statusCode,
          ipAddress: req.ip?.slice(0, 100) ?? null,
          metadata: {
            userAgent: req.get("user-agent")?.slice(0, 500) ?? null,
          },
        },
      })
      .catch((error: unknown) => {
        console.error("Admin audit event could not be persisted", error);
      });
  });
  next();
};
