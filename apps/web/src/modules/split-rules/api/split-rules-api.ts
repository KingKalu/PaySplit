import { apiClient } from "../../../lib/api/client";

export type SplitRule = {
  id: string;
  name: string;
  destinationType: "WALLET" | "BENEFICIARY";
  walletId: string | null;
  beneficiaryId: string | null;
  allocationMethod: "FIXED_AMOUNT" | "PERCENTAGE";
  allocationValue: string;
  priority: number;
  status: "DRAFT" | "ACTIVE" | "PAUSED";
  createdAt: string;
  updatedAt: string;
  allocatedThisMonth?: string;
};

export type CreateSplitRuleInput =
  | {
      name: string;
      destinationType: "WALLET";
      walletId: string;
      allocationMethod: "FIXED_AMOUNT" | "PERCENTAGE";
      allocationValue: string;
      priority: number;
    }
  | {
      name: string;
      destinationType: "BENEFICIARY";
      beneficiaryId: string;
      allocationMethod: "FIXED_AMOUNT" | "PERCENTAGE";
      allocationValue: string;
      priority: number;
    };

export type UpdateSplitRuleInput = {
  name?: string;
  allocationMethod?: "FIXED_AMOUNT" | "PERCENTAGE";
  allocationValue?: string;
  priority?: number;
};

export const getSplitRules = async (): Promise<SplitRule[]> => {
  const { data } = await apiClient.get<{ rules: SplitRule[] }>("/split-rules");
  return data.rules;
};

export const createSplitRule = async (
  input: CreateSplitRuleInput,
): Promise<SplitRule> => {
  const { data } = await apiClient.post<{ rule: SplitRule }>(
    "/split-rules",
    input,
  );
  return data.rule;
};

export const updateSplitRule = async (
  ruleId: string,
  input: UpdateSplitRuleInput,
): Promise<SplitRule> => {
  const { data } = await apiClient.patch<{ rule: SplitRule }>(
    `/split-rules/${ruleId}`,
    input,
  );
  return data.rule;
};

export const activateSplitRule = async (
  ruleId: string,
): Promise<SplitRule> => {
  const { data } = await apiClient.post<{ rule: SplitRule }>(
    `/split-rules/${ruleId}/activate`,
  );
  return data.rule;
};

export const pauseSplitRule = async (ruleId: string): Promise<SplitRule> => {
  const { data } = await apiClient.post<{ rule: SplitRule }>(
    `/split-rules/${ruleId}/pause`,
  );
  return data.rule;
};

export const resumeSplitRule = async (ruleId: string): Promise<SplitRule> => {
  const { data } = await apiClient.post<{ rule: SplitRule }>(
    `/split-rules/${ruleId}/resume`,
  );
  return data.rule;
};

export const deleteSplitRule = async (ruleId: string): Promise<void> => {
  await apiClient.delete(`/split-rules/${ruleId}`);
};
