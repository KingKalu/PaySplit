import { useMutation, useQueryClient } from "@tanstack/react-query";
import { deleteBeneficiary } from "../api/beneficiaries-api";
import { splitRuleQueryKeys } from "../../split-rules/queries/split-rule-query-keys";
import { beneficiaryQueryKeys } from "../queries/beneficiary-query-keys";

export const useDeleteBeneficiaryMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (beneficiaryId: string) => deleteBeneficiary(beneficiaryId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: beneficiaryQueryKeys.all }),
        queryClient.invalidateQueries({ queryKey: splitRuleQueryKeys.all }),
      ]);
    },
  });
};
