import { z } from "zod";

const beneficiaryCategorySchema = z.enum([
  "FAMILY",
  "PERSONAL",
  "RENT",
  "UTILITIES",
  "EDUCATION",
  "BILLS",
  "OTHER",
]);

const bankCodeSchema = z
  .string()
  .trim()
  .max(20)
  .transform((value) => value || null)
  .nullable()
  .optional();

const paymentNarrationSchema = z
  .string()
  .trim()
  .max(200)
  .transform((value) => value || null)
  .nullable()
  .optional();

const beneficiaryFields = {
  name: z.string().trim().min(1).max(100),
  category: beneficiaryCategorySchema,
  bankCode: bankCodeSchema,
  bankName: z.string().trim().min(1).max(100),
  accountNumber: z
    .string()
    .trim()
    .regex(/^\d{10}$/, "Account number must be 10 digits"),
  accountName: z.string().trim().min(1).max(100),
  paymentNarration: paymentNarrationSchema,
};

export const createBeneficiarySchema = z.object(beneficiaryFields).strict();

export const updateBeneficiarySchema = z
  .object({
    name: beneficiaryFields.name.optional(),
    category: beneficiaryFields.category.optional(),
    bankCode: beneficiaryFields.bankCode,
    bankName: beneficiaryFields.bankName.optional(),
    accountNumber: beneficiaryFields.accountNumber.optional(),
    accountName: beneficiaryFields.accountName.optional(),
    paymentNarration: beneficiaryFields.paymentNarration,
  })
  .strict()
  .refine((beneficiary) => Object.keys(beneficiary).length > 0, {
    message: "At least one Beneficiary field must be provided",
  });

export const resolveBankAccountSchema = z
  .object({
    bankCode: z.string().trim().min(1).max(20),
    accountNumber: z
      .string()
      .trim()
      .regex(/^\d{10}$/, "Account number must be 10 digits"),
  })
  .strict();
