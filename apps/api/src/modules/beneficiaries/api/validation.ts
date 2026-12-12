import { z } from "zod";

export const resolveBankAccountSchema = z
  .object({
    bankCode: z.string().trim().min(1).max(20),
    accountNumber: z
      .string()
      .trim()
      .regex(/^\d{10}$/, "Account number must be 10 digits"),
  })
  .strict();
