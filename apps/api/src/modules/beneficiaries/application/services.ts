import type {
  PaymentProvider,
  ResolveBankAccountInput,
} from "../../../shared/domain/payment-provider.js";
import { HttpError } from "../../../core/http/error-handler.js";
import type {
  Beneficiary,
  BeneficiaryDetails,
  BeneficiaryRepository,
  CreateBeneficiary,
  UpdateBeneficiary,
} from "../domain/interfaces.js";

export class BeneficiaryService {
  constructor(
    private readonly beneficiaryRepository: BeneficiaryRepository,
    private readonly paymentProvider: PaymentProvider,
  ) {}

  create(userId: string, input: CreateBeneficiary): Promise<Beneficiary> {
    return this.beneficiaryRepository.create(userId, input);
  }

  list(userId: string): Promise<Beneficiary[]> {
    return this.beneficiaryRepository.findAllByUserId(userId);
  }

  async get(userId: string, beneficiaryId: string): Promise<Beneficiary> {
    const beneficiary = await this.beneficiaryRepository.findById(
      userId,
      beneficiaryId,
    );
    if (!beneficiary) {
      throw new HttpError(404, "Beneficiary not found");
    }

    return beneficiary;
  }

  async getDetails(
    userId: string,
    beneficiaryId: string,
  ): Promise<BeneficiaryDetails> {
    const beneficiary = await this.get(userId, beneficiaryId);
    const totalAllocated =
      await this.beneficiaryRepository.sumSuccessfulTransfersByUserId(
        userId,
        beneficiaryId,
      );

    return { beneficiary, totalAllocated };
  }

  async update(
    userId: string,
    beneficiaryId: string,
    input: UpdateBeneficiary,
  ): Promise<Beneficiary> {
    const beneficiary = await this.beneficiaryRepository.updateById(
      userId,
      beneficiaryId,
      input,
    );
    if (!beneficiary) {
      throw new HttpError(404, "Beneficiary not found");
    }

    return beneficiary;
  }

  async delete(userId: string, beneficiaryId: string): Promise<void> {
    const deleted = await this.beneficiaryRepository.softDeleteById(
      userId,
      beneficiaryId,
    );
    if (!deleted) {
      throw new HttpError(404, "Beneficiary not found");
    }
  }

  listSupportedBanks() {
    return this.paymentProvider.listSupportedBanks();
  }

  resolveBankAccount(input: ResolveBankAccountInput) {
    return this.paymentProvider.resolveBankAccount(input);
  }
}
