import { useQuery } from "@tanstack/react-query";
import { getSalaryAccounts } from "../api/salary-accounts-api";
import { salaryAccountQueryKeys } from "./salary-account-query-keys";

export const useSalaryAccountsQuery = (enabled = true) =>
  useQuery({
    queryKey: salaryAccountQueryKeys.list,
    queryFn: getSalaryAccounts,
    enabled,
    retry: false,
    refetchInterval: (query) =>
      query.state.data?.some(
        (account) => account.provisioningStatus === "PENDING",
      )
        ? 15_000
        : false,
  });
