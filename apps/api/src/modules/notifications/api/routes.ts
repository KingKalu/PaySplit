import { Router } from "express";
import { z } from "zod";
import { authenticate, currentUser } from "../../../core/http/authentication.js";
import { HttpError } from "../../../core/http/error-handler.js";
import { authProvider } from "../../auth/api/dependencies.js";
import { notificationService } from "./dependencies.js";

const updateSchema = z.object({
  salaryReceivedEmail: z.boolean().optional(),
  transferEmail: z.boolean().optional(),
  monthlySummaryEmail: z.boolean().optional(),
}).strict().refine((value) => Object.keys(value).length > 0, {
  message: "At least one notification preference is required",
});

const router = Router();
router.use(authenticate(authProvider), currentUser);

router.get("/preferences", async (req, res) => {
  if (!req.user) throw new HttpError(401, "Authentication required");
  res.json({
    preferences: await notificationService.getPreferences(req.user.id),
  });
});

router.patch("/preferences", async (req, res) => {
  if (!req.user) throw new HttpError(401, "Authentication required");
  const update = updateSchema.parse(req.body);
  const current = await notificationService.getPreferences(req.user.id);
  res.json({
    preferences: await notificationService.updatePreferences(req.user.id, {
      ...current,
      ...update,
    }),
  });
});

export default router;
