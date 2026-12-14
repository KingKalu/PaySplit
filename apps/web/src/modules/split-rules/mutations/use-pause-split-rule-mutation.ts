import { useMutation, useQueryClient } from "@tanstack/react-query";
import { pauseSplitRule } from "../api/split-rules-api";
import { splitRuleQueryKeys } from "../queries/split-rule-query-keys";

export const usePauseSplitRuleMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: pauseSplitRule,
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: splitRuleQueryKeys.all }),
  });
};
