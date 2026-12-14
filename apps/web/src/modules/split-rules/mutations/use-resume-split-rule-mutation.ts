import { useMutation, useQueryClient } from "@tanstack/react-query";
import { resumeSplitRule } from "../api/split-rules-api";
import { splitRuleQueryKeys } from "../queries/split-rule-query-keys";

export const useResumeSplitRuleMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: resumeSplitRule,
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: splitRuleQueryKeys.all }),
  });
};
