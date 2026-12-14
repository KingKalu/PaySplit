export type BeneficiaryCategory =
  | "FAMILY"
  | "PERSONAL"
  | "RENT"
  | "UTILITIES"
  | "EDUCATION"
  | "BILLS"
  | "OTHER";

export type Beneficiary = {
  id: string;
  userId: string;
  name: string;
  category: BeneficiaryCategory;
  bankCode: string | null;
  bankName: string;
  accountNumber: string;
  accountName: string;
  paymentNarration: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type CreateBeneficiary = {
  name: string;
  category: BeneficiaryCategory;
  bankCode?: string | null;
  bankName: string;
  accountNumber: string;
  accountName: string;
  paymentNarration?: string | null;
};

export type UpdateBeneficiary = Partial<CreateBeneficiary>;

export interface BeneficiaryRepository {
  create(userId: string, input: CreateBeneficiary): Promise<Beneficiary>;
  findAllByUserId(userId: string): Promise<Beneficiary[]>;
  findById(userId: string, beneficiaryId: string): Promise<Beneficiary | null>;
  sumSuccessfulTransfersByUserId(
    userId: string,
    beneficiaryId: string,
  ): Promise<bigint>;
  updateById(
    userId: string,
    beneficiaryId: string,
    update: UpdateBeneficiary,
  ): Promise<Beneficiary | null>;
  softDeleteById(userId: string, beneficiaryId: string): Promise<boolean>;
}

export type BeneficiaryDetails = {
  beneficiary: Beneficiary;
  totalAllocated: bigint;
};
