import { useQuery } from "@tanstack/react-query";
import { getWallets } from "../api/wallets-api";
import { walletQueryKeys } from "./wallet-query-keys";

export const useWalletsQuery = (enabled = true) =>
  useQuery({
    queryKey: walletQueryKeys.list,
    queryFn: getWallets,
    enabled,
    retry: false,
  });
