import { z } from "zod";
import { isValidWalletTargetAmount } from "../domain/policy.js";

const walletCategorySchema = z.enum([
  "SAVINGS",
  "EMERGENCY",
  "RENT",
  "BILLS",
  "EDUCATION",
  "TRAVEL",
  "INVESTMENT",
  "OTHER",
]);

const targetAmountSchema = z
  .union([z.string(), z.number().finite()])
  .transform(String)
  .refine(isValidWalletTargetAmount, {
    message:
      "Target amount must be positive and have at most two decimal places",
  });
const descriptionSchema = z
  .string()
  .trim()
  .max(500)
  .transform((value) => value || null);

export const createWalletSchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    category: walletCategorySchema,
    targetAmount: targetAmountSchema.nullable().optional(),
    description: descriptionSchema.nullable().optional(),
  })
  .strict();

export const updateWalletSchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    category: walletCategorySchema.optional(),
    targetAmount: targetAmountSchema.nullable().optional(),
    description: descriptionSchema.nullable().optional(),
  })
  .strict()
  .refine((wallet) => Object.keys(wallet).length > 0, {
    message: "At least one Wallet field must be provided",
  });

const movementAmountSchema = z
  .string()
  .trim()
  .regex(/^(?:0|[1-9]\d{0,16})(?:\.\d{1,2})?$/)
  .refine(isValidWalletTargetAmount, {
    message: "Amount must be positive and have at most two decimal places",
  })
  .transform((value) => {
    const [wholeUnits, fractionalUnits = ""] = value.split(".");
    return BigInt(wholeUnits) * 100n + BigInt(fractionalUnits.padEnd(2, "0"));
  })
  .refine((value) => value <= 9_223_372_036_854_775_807n, {
    message: "Amount exceeds the supported ledger limit",
  });

export const walletMovementSchema = z
  .object({
    amount: movementAmountSchema,
    idempotencyKey: z.uuid(),
  })
  .strict();
