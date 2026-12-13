import { useQuery } from "@tanstack/react-query";
import { getKycStatus } from "../api/kyc-api";
import { kycQueryKeys } from "./kyc-query-keys";

export const useKycStatusQuery = (enabled = true) =>
  useQuery({
    queryKey: kycQueryKeys.status,
    queryFn: getKycStatus,
    enabled,
    retry: false,
    staleTime: 30_000,
  });
