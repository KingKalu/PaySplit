import { HePaidPaymentProvider } from "../../../shared/infrastructure/hepaid-payment-provider.js";
import { BeneficiaryService } from "../application/services.js";

const paymentProvider = new HePaidPaymentProvider();

export const beneficiaryService = new BeneficiaryService(paymentProvider);
