import { useMutation, useQueryClient } from "@tanstack/react-query";
import { activateSplitRule } from "../api/split-rules-api";
import { splitRuleQueryKeys } from "../queries/split-rule-query-keys";

export const useActivateSplitRuleMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: activateSplitRule,
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: splitRuleQueryKeys.all }),
  });
};
