import type { RequestHandler } from "express";
import { HttpError } from "../../../core/http/error-handler.js";
import { PaymentProviderError } from "../../../shared/domain/payment-provider.js";
import { beneficiaryService } from "./dependencies.js";
import { resolveBankAccountSchema } from "./validation.js";

const logProviderFailure = (operation: string, error: PaymentProviderError) => {
  console.error(`Beneficiary ${operation} provider request failed`, {
    providerCode: error.providerCode,
    reason: error.message,
  });
};

export const listSupportedBanksController: RequestHandler = async (
  _req,
  res,
) => {
  try {
    res.json({ banks: await beneficiaryService.listSupportedBanks() });
  } catch (error) {
    if (error instanceof PaymentProviderError) {
      logProviderFailure("bank listing", error);
      throw new HttpError(502, "Supported banks provider is unavailable");
    }

    throw error;
  }
};

export const resolveBankAccountController: RequestHandler = async (
  req,
  res,
) => {
  const input = resolveBankAccountSchema.parse(req.body);

  try {
    const account = await beneficiaryService.resolveBankAccount(input);
    res.json({ account });
  } catch (error) {
    if (error instanceof PaymentProviderError) {
      if (error.providerCode === "invalid_recipient") {
        throw new HttpError(
          422,
          "No bank account matches the provided details",
        );
      }

      logProviderFailure("account lookup", error);
      throw new HttpError(502, "Account verification provider is unavailable");
    }

    throw error;
  }
};
