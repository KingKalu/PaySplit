import type { RequestHandler } from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { HttpError } from "../../../core/http/error-handler.js";
import { PaymentProviderError } from "../../../shared/domain/payment-provider.js";
import { salaryAccountService } from "./dependencies.js";

const provisionSalaryAccountSchema = z
  .object({
    method: z.enum(["BVN", "NIN"]),
    identifier: z.string().regex(/^\d{11}$/, "Must be 11 digits"),
  })
  .strict();

export const getSalaryAccountsController: RequestHandler = async (req, res) => {
  const user = req.user;
  if (!user) {
    throw new HttpError(401, "Authentication required");
  }

  const accounts = await salaryAccountService.getForUserWithBalances(user.id);
  res.json({
    accounts: accounts.map((account) => ({
      id: account.id,
      bankCode: account.bankCode,
      bankName: account.bankName,
      accountNumber: account.accountNumber,
      provisioningStatus: account.provisioningStatus,
      createdAt: account.createdAt,
      balance: account.balance,
    })),
  });
};

export const provisionSalaryAccountController: RequestHandler = async (
  req,
  res,
) => {
  const user = req.user;
  if (!user) {
    throw new HttpError(401, "Authentication required");
  }

  const { method, identifier } = provisionSalaryAccountSchema.parse(req.body);

  try {
    const result = await salaryAccountService.provisionForUser(
      { id: user.id, email: user.email, name: user.name },
      method,
      identifier,
      randomUUID(),
    );
    res.status(result.created ? 201 : 200).json({
      accounts: result.accounts.map((account) => ({
        id: account.id,
        bankCode: account.bankCode,
        bankName: account.bankName,
        accountNumber: account.accountNumber,
        provisioningStatus: account.provisioningStatus,
      })),
    });
  } catch (error) {
    if (error instanceof PaymentProviderError) {
      console.error("Salary account provider request failed", {
        providerCode: error.providerCode,
        reason: error.message,
      });
      throw new HttpError(502, "Salary account provider is unavailable");
    }

    throw error;
  }
};
