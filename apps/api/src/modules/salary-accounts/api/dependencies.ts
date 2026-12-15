import { prisma } from "../../../core/prisma.js";
import { settings } from "../../../core/settings.js";
import { HePaidPaymentProvider } from "../../../shared/infrastructure/hepaid-payment-provider.js";
import { PrismaKycRepository } from "../../kyc/infrastructure/prisma_kyc_repository.js";
import { SalaryAccountService } from "../application/services.js";
import { PrismaSalaryAccountRepository } from "../infrastructure/prisma_salary_account_repository.js";
import { notificationService } from "../../notifications/api/dependencies.js";

const paymentProvider = new HePaidPaymentProvider();
const salaryAccountRepository = new PrismaSalaryAccountRepository(prisma);
const kycRepository = new PrismaKycRepository(prisma);

export const salaryAccountService = new SalaryAccountService(
  paymentProvider,
  salaryAccountRepository,
  kycRepository,
  settings.kycIdentifierHmacSecret,
  notificationService,
);
