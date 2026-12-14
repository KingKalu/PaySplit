import { useQuery } from "@tanstack/react-query";
import { getBeneficiary } from "../api/beneficiaries-api";
import { beneficiaryQueryKeys } from "./beneficiary-query-keys";

export const useBeneficiaryQuery = (beneficiaryId: string, enabled = true) =>
  useQuery({
    queryKey: beneficiaryQueryKeys.detail(beneficiaryId),
    queryFn: () => getBeneficiary(beneficiaryId),
    enabled: enabled && Boolean(beneficiaryId),
    retry: false,
  });
