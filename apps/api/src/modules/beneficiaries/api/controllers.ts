import type { RequestHandler } from "express";
import { z } from "zod";
import { HttpError } from "../../../core/http/error-handler.js";
import { formatMinorUnits } from "../../../shared/domain/minor-units.js";
import { PaymentProviderError } from "../../../shared/domain/payment-provider.js";
import type { Beneficiary } from "../domain/interfaces.js";
import { maskBeneficiaryAccountNumber } from "../domain/policy.js";
import { beneficiaryService } from "./dependencies.js";
import {
  createBeneficiarySchema,
  resolveBankAccountSchema,
  updateBeneficiarySchema,
} from "./validation.js";

const getAuthenticatedUserId = (userId?: string): string => {
  if (!userId) {
    throw new HttpError(401, "Authentication required");
  }

  return userId;
};

const getBeneficiaryId = (beneficiaryId: string | string[]): string =>
  z.uuid().parse(beneficiaryId);

const toBeneficiaryResponse = (beneficiary: Beneficiary) => ({
  id: beneficiary.id,
  name: beneficiary.name,
  category: beneficiary.category,
  bankCode: beneficiary.bankCode,
  bankName: beneficiary.bankName,
  accountNumber: maskBeneficiaryAccountNumber(beneficiary.accountNumber),
  accountName: beneficiary.accountName,
  paymentNarration: beneficiary.paymentNarration,
  createdAt: beneficiary.createdAt,
  updatedAt: beneficiary.updatedAt,
});

export const createBeneficiaryController: RequestHandler = async (req, res) => {
  const userId = getAuthenticatedUserId(req.user?.id);
  const input = createBeneficiarySchema.parse(req.body);
  const beneficiary = await beneficiaryService.create(userId, input);

  res.status(201).json({ beneficiary: toBeneficiaryResponse(beneficiary) });
};

export const listBeneficiariesController: RequestHandler = async (req, res) => {
  const userId = getAuthenticatedUserId(req.user?.id);
  const beneficiaries = await beneficiaryService.list(userId);

  res.json({ beneficiaries: beneficiaries.map(toBeneficiaryResponse) });
};

export const getBeneficiaryController: RequestHandler = async (req, res) => {
  const userId = getAuthenticatedUserId(req.user?.id);
  const details = await beneficiaryService.getDetails(
    userId,
    getBeneficiaryId(req.params.id),
  );

  res.json({
    beneficiary: {
      ...toBeneficiaryResponse(details.beneficiary),
      totalAllocated: formatMinorUnits(details.totalAllocated),
    },
  });
};

export const updateBeneficiaryController: RequestHandler = async (req, res) => {
  const userId = getAuthenticatedUserId(req.user?.id);
  const update = updateBeneficiarySchema.parse(req.body);
  const beneficiary = await beneficiaryService.update(
    userId,
    getBeneficiaryId(req.params.id),
    update,
  );

  res.json({ beneficiary: toBeneficiaryResponse(beneficiary) });
};

export const deleteBeneficiaryController: RequestHandler = async (req, res) => {
  const userId = getAuthenticatedUserId(req.user?.id);

  await beneficiaryService.delete(userId, getBeneficiaryId(req.params.id));
  res.status(204).end();
};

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
