export type SplitRuleDestinationType = "WALLET" | "BENEFICIARY";
export type SplitRuleAllocationMethod = "FIXED_AMOUNT" | "PERCENTAGE";

export type SplitRule = {
  id: string;
  userId: string;
  name: string;
  destinationType: SplitRuleDestinationType;
  walletId: string | null;
  beneficiaryId: string | null;
  allocationMethod: SplitRuleAllocationMethod;
  allocationValue: string;
  priority: number;
  status: "DRAFT" | "ACTIVE" | "PAUSED";
  createdAt: Date;
  updatedAt: Date;
};

export type CreateSplitRule = {
  name: string;
  destinationType: SplitRuleDestinationType;
  walletId?: string;
  beneficiaryId?: string;
  allocationMethod: SplitRuleAllocationMethod;
  allocationValue: string;
  priority: number;
};

export type CreateSplitRuleResult =
  | { kind: "CREATED"; rule: SplitRule }
  | { kind: "DESTINATION_NOT_FOUND" }
  | { kind: "DESTINATION_CONFLICT" };

export interface SplitRuleRepository {
  create(userId: string, input: CreateSplitRule): Promise<CreateSplitRuleResult>;
  findAllByUserId(userId: string): Promise<SplitRule[]>;
}
