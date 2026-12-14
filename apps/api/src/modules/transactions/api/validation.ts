import { z } from "zod";

const transactionTypeSchema = z.enum([
  "SALARY_RECEIPT",
  "WALLET_ALLOCATION",
  "WALLET_RETURN",
  "BENEFICIARY_TRANSFER",
  "FEE",
  "REVERSAL",
  "OTHER",
]);
const transactionStatusSchema = z.enum(["PENDING", "POSTED", "FAILED"]);

export const transactionIdSchema = z.uuid();

export const transactionHistoryQuerySchema = z
  .object({
    type: transactionTypeSchema.optional(),
    status: transactionStatusSchema.optional(),
    destinationType: z.enum(["WALLET", "BENEFICIARY"]).optional(),
    destinationId: z.uuid().optional(),
    walletId: z.uuid().optional(),
    direction: z.enum(["IN", "OUT"]).optional(),
    startDate: z.iso.date().optional(),
    endDate: z.iso.date().optional(),
    search: z.string().trim().min(1).max(200).optional(),
    page: z.coerce.number().int().min(1).max(1_000_000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict()
  .refine(
    ({ startDate, endDate }) => !startDate || !endDate || startDate <= endDate,
    {
      message: "startDate must be on or before endDate",
      path: ["endDate"],
    },
  )
  .refine(({ direction, walletId }) => !direction || Boolean(walletId), {
    message: "walletId is required when filtering by direction",
    path: ["walletId"],
  });
