import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  createSplitRule,
  type CreateSplitRuleInput,
} from "../api/split-rules-api";
import { splitRuleQueryKeys } from "../queries/split-rule-query-keys";

export const useCreateSplitRuleMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateSplitRuleInput) => createSplitRule(input),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: splitRuleQueryKeys.all }),
  });
};
