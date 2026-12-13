import { z } from "zod";

const allocationValueSchema = z
  .string()
  .trim()
  .regex(/^\d{1,15}(?:\.\d{1,4})?$/, "Allocation must be a positive number")
  .refine((value) => Number(value) > 0, "Allocation must be a positive number");

export const createSplitRuleSchema = z
  .discriminatedUnion("destinationType", [
    z.object({
      name: z.string().trim().min(1).max(100),
      destinationType: z.literal("WALLET"),
      walletId: z.uuid(),
      allocationMethod: z.enum(["FIXED_AMOUNT", "PERCENTAGE"]),
      allocationValue: allocationValueSchema,
      priority: z.number().int().min(1).max(10),
    }).strict(),
    z.object({
      name: z.string().trim().min(1).max(100),
      destinationType: z.literal("BENEFICIARY"),
      beneficiaryId: z.uuid(),
      allocationMethod: z.enum(["FIXED_AMOUNT", "PERCENTAGE"]),
      allocationValue: allocationValueSchema,
      priority: z.number().int().min(1).max(10),
    }).strict(),
  ])
  .superRefine((rule, context) => {
    if (
      rule.allocationMethod === "PERCENTAGE" &&
      Number(rule.allocationValue) > 100
    ) {
      context.addIssue({
        code: "custom",
        path: ["allocationValue"],
        message: "Percentage allocation cannot exceed 100",
      });
    }
    if (
      rule.allocationMethod === "FIXED_AMOUNT" &&
      rule.allocationValue.includes(".") &&
      rule.allocationValue.split(".")[1].length > 2
    ) {
      context.addIssue({
        code: "custom",
        path: ["allocationValue"],
        message: "Fixed amounts can have at most two decimal places",
      });
    }
    if (
      rule.allocationMethod === "PERCENTAGE" &&
      rule.allocationValue.includes(".") &&
      rule.allocationValue.split(".")[1].length > 2
    ) {
      context.addIssue({
        code: "custom",
        path: ["allocationValue"],
        message: "Percentage allocations can have at most two decimal places",
      });
    }
  });
