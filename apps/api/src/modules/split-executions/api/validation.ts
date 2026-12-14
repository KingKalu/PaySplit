import { z } from "zod";

export const runNowSchema = z.object({ idempotencyKey: z.uuid() }).strict();

export const splitExecutionIdSchema = z.uuid();

export const splitExecutionHistoryQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(1_000_000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict();
