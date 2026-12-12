import { HePaidPaymentProvider } from "../../../shared/infrastructure/hepaid-payment-provider.js";
import { prisma } from "../../../core/prisma.js";
import { BeneficiaryService } from "../application/services.js";
import { PrismaBeneficiaryRepository } from "../infrastructure/prisma_beneficiary_repository.js";

const paymentProvider = new HePaidPaymentProvider();
const beneficiaryRepository = new PrismaBeneficiaryRepository(prisma);

export const beneficiaryService = new BeneficiaryService(
  beneficiaryRepository,
  paymentProvider,
);
