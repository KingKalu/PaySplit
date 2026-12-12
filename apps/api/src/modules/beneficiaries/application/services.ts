import type {
  PaymentProvider,
  ResolveBankAccountInput,
} from "../../../shared/domain/payment-provider.js";

export class BeneficiaryService {
  constructor(private readonly paymentProvider: PaymentProvider) {}

  listSupportedBanks() {
    return this.paymentProvider.listSupportedBanks();
  }

  resolveBankAccount(input: ResolveBankAccountInput) {
    return this.paymentProvider.resolveBankAccount(input);
  }
}
