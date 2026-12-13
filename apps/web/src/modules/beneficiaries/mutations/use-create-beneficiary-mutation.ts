import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  createBeneficiary,
  type CreateBeneficiaryInput,
} from "../api/beneficiaries-api";
import { beneficiaryQueryKeys } from "../queries/beneficiary-query-keys";

export const useCreateBeneficiaryMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateBeneficiaryInput) => createBeneficiary(input),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: beneficiaryQueryKeys.all }),
  });
};
