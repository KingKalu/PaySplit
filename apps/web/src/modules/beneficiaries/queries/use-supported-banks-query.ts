import { useQuery } from "@tanstack/react-query";
import { getSupportedBanks } from "../api/beneficiaries-api";
import { beneficiaryQueryKeys } from "./beneficiary-query-keys";

export const useSupportedBanksQuery = (enabled = true) =>
  useQuery({
    queryKey: beneficiaryQueryKeys.banks,
    queryFn: getSupportedBanks,
    enabled,
    retry: false,
    staleTime: 60 * 60 * 1000,
  });
