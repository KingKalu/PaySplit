import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  updateBeneficiary,
  type UpdateBeneficiaryInput,
} from "../api/beneficiaries-api";
import { beneficiaryQueryKeys } from "../queries/beneficiary-query-keys";

export const useUpdateBeneficiaryMutation = (beneficiaryId: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: UpdateBeneficiaryInput) =>
      updateBeneficiary(beneficiaryId, input),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: beneficiaryQueryKeys.all }),
  });
};
