import { z } from "zod";

const allocationValueSchema = z
  .string()
  .trim()
  .regex(/^\d{1,15}(?:\.\d{1,4})?$/, "Allocation must be a positive number")
  .refine((value) => Number(value) > 0, "Allocation must be a positive number");

const validateAllocation = (
  allocationMethod: "FIXED_AMOUNT" | "PERCENTAGE",
  allocationValue: string,
  context: z.RefinementCtx,
) => {
  if (allocationMethod === "PERCENTAGE" && Number(allocationValue) > 100) {
    context.addIssue({
      code: "custom",
      path: ["allocationValue"],
      message: "Percentage allocation cannot exceed 100",
    });
  }
  if (
    allocationMethod === "FIXED_AMOUNT" &&
    allocationValue.includes(".") &&
    allocationValue.split(".")[1].length > 2
  ) {
    context.addIssue({
      code: "custom",
      path: ["allocationValue"],
      message: "Fixed amounts can have at most two decimal places",
    });
  }
  if (
    allocationMethod === "PERCENTAGE" &&
    allocationValue.includes(".") &&
    allocationValue.split(".")[1].length > 2
  ) {
    context.addIssue({
      code: "custom",
      path: ["allocationValue"],
      message: "Percentage allocations can have at most two decimal places",
    });
  }
};

export const createSplitRuleSchema = z
  .discriminatedUnion("destinationType", [
    z
      .object({
        name: z.string().trim().min(1).max(100),
        destinationType: z.literal("WALLET"),
        walletId: z.uuid(),
        allocationMethod: z.enum(["FIXED_AMOUNT", "PERCENTAGE"]),
        allocationValue: allocationValueSchema,
        priority: z.number().int().min(1).max(10),
      })
      .strict(),
    z
      .object({
        name: z.string().trim().min(1).max(100),
        destinationType: z.literal("BENEFICIARY"),
        beneficiaryId: z.uuid(),
        allocationMethod: z.enum(["FIXED_AMOUNT", "PERCENTAGE"]),
        allocationValue: allocationValueSchema,
        priority: z.number().int().min(1).max(10),
      })
      .strict(),
  ])
  .superRefine((rule, context) => {
    validateAllocation(rule.allocationMethod, rule.allocationValue, context);
  });

export const updateSplitRuleSchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    destinationType: z.enum(["WALLET", "BENEFICIARY"]).optional(),
    walletId: z.uuid().optional(),
    beneficiaryId: z.uuid().optional(),
    allocationMethod: z.enum(["FIXED_AMOUNT", "PERCENTAGE"]).optional(),
    allocationValue: allocationValueSchema.optional(),
    priority: z.number().int().min(1).max(10).optional(),
  })
  .strict()
  .superRefine((rule, context) => {
    if (Object.keys(rule).length === 0) {
      context.addIssue({
        code: "custom",
        message: "At least one field must be provided",
      });
    }

    const hasDestinationUpdate =
      rule.destinationType !== undefined ||
      rule.walletId !== undefined ||
      rule.beneficiaryId !== undefined;
    if (hasDestinationUpdate) {
      if (rule.destinationType === "WALLET") {
        if (!rule.walletId || rule.beneficiaryId !== undefined) {
          context.addIssue({
            code: "custom",
            path: ["walletId"],
            message: "A Wallet destination is required",
          });
        }
      } else if (rule.destinationType === "BENEFICIARY") {
        if (!rule.beneficiaryId || rule.walletId !== undefined) {
          context.addIssue({
            code: "custom",
            path: ["beneficiaryId"],
            message: "A Beneficiary destination is required",
          });
        }
      } else {
        context.addIssue({
          code: "custom",
          path: ["destinationType"],
          message: "Destination type is required when changing destination",
        });
      }
    }

    const hasAllocationUpdate =
      rule.allocationMethod !== undefined || rule.allocationValue !== undefined;
    if (hasAllocationUpdate) {
      if (
        rule.allocationMethod === undefined ||
        rule.allocationValue === undefined
      ) {
        context.addIssue({
          code: "custom",
          path: ["allocationValue"],
          message: "Allocation method and value must be updated together",
        });
      } else {
        validateAllocation(
          rule.allocationMethod,
          rule.allocationValue,
          context,
        );
      }
    }
  });
