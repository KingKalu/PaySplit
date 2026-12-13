import { useQuery } from "@tanstack/react-query";
import { getBeneficiaries } from "../api/beneficiaries-api";
import { beneficiaryQueryKeys } from "./beneficiary-query-keys";

export const useBeneficiariesQuery = (enabled = true) =>
  useQuery({
    queryKey: beneficiaryQueryKeys.list,
    queryFn: getBeneficiaries,
    enabled,
    retry: false,
  });
