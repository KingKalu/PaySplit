export type SplitRuleDestinationType = "WALLET" | "BENEFICIARY";
export type SplitRuleAllocationMethod = "FIXED_AMOUNT" | "PERCENTAGE";
export type SplitRuleStatus = "DRAFT" | "ACTIVE" | "PAUSED";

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
  status: SplitRuleStatus;
  createdAt: Date;
  updatedAt: Date;
};

export type SplitRuleListItem = SplitRule & {
  allocatedThisMonth: string;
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

export type UpdateSplitRule = {
  name?: string;
  destinationType?: SplitRuleDestinationType;
  walletId?: string;
  beneficiaryId?: string;
  allocationMethod?: SplitRuleAllocationMethod;
  allocationValue?: string;
  priority?: number;
};

export type CreateSplitRuleResult =
  | { kind: "CREATED"; rule: SplitRule }
  | { kind: "DESTINATION_NOT_FOUND" }
  | { kind: "DESTINATION_CONFLICT" };

export type UpdateSplitRuleResult =
  | { kind: "UPDATED"; rule: SplitRule }
  | { kind: "NOT_FOUND" }
  | { kind: "DESTINATION_NOT_FOUND" }
  | { kind: "DESTINATION_CONFLICT" };

export type ChangeSplitRuleStatusResult =
  | { kind: "UPDATED"; rule: SplitRule }
  | { kind: "NOT_FOUND" }
  | { kind: "STATUS_CONFLICT" };

export interface SplitRuleRepository {
  create(
    userId: string,
    input: CreateSplitRule,
  ): Promise<CreateSplitRuleResult>;
  findAllByUserId(userId: string): Promise<SplitRuleListItem[]>;
  findById(userId: string, ruleId: string): Promise<SplitRule | null>;
  findByDestination(
    userId: string,
    destinationType: SplitRuleDestinationType,
    destinationId: string,
  ): Promise<SplitRule | null>;
  updateById(
    userId: string,
    ruleId: string,
    input: UpdateSplitRule,
  ): Promise<UpdateSplitRuleResult>;
  changeStatus(
    userId: string,
    ruleId: string,
    expectedStatus: SplitRuleStatus,
    targetStatus: SplitRuleStatus,
  ): Promise<ChangeSplitRuleStatusResult>;
  deleteById(userId: string, ruleId: string): Promise<boolean>;
}
