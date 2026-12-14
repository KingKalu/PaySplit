import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  updateSplitRule,
  type UpdateSplitRuleInput,
} from "../api/split-rules-api";
import { splitRuleQueryKeys } from "../queries/split-rule-query-keys";

export const useUpdateSplitRuleMutation = (ruleId: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: UpdateSplitRuleInput) => updateSplitRule(ruleId, input),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: splitRuleQueryKeys.all }),
  });
};
