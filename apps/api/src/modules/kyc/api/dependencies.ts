import { createIdentityVerificationProvider } from "../../../shared/application/identity-verification-provider-factory.js";
import { DojahIdentityVerificationProvider } from "../../../shared/infrastructure/dojah-identity-verification-provider.js";
import { MockIdentityVerificationProvider } from "../../../shared/infrastructure/mock-identity-verification-provider.js";
import { prisma } from "../../../core/prisma.js";
import { settings } from "../../../core/settings.js";
import { KycService } from "../application/services.js";
import { PrismaKycRepository } from "../infrastructure/prisma_kyc_repository.js";
import { createFinancialEligibilityMiddleware } from "./financial-eligibility-middleware.js";
import { salaryAccountService } from "../../salary-accounts/api/dependencies.js";

const identityVerificationProvider = createIdentityVerificationProvider({
  mock: () => new MockIdentityVerificationProvider(),
  dojah: () => new DojahIdentityVerificationProvider(),
});
const kycRepository = new PrismaKycRepository(prisma);

export const requireFinancialEligibility =
  createFinancialEligibilityMiddleware(kycRepository);

export const kycService = new KycService(
  identityVerificationProvider,
  kycRepository,
  settings.kycIdentifierHmacSecret,
  salaryAccountService,
);
