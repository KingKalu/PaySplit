import { useMutation, useQueryClient } from "@tanstack/react-query";
import { deleteSplitRule } from "../api/split-rules-api";
import { splitRuleQueryKeys } from "../queries/split-rule-query-keys";

export const useDeleteSplitRuleMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: deleteSplitRule,
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: splitRuleQueryKeys.all }),
  });
};
