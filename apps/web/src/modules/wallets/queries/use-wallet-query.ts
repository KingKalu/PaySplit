import { useQuery } from "@tanstack/react-query";
import { getWallet } from "../api/wallets-api";
import { walletQueryKeys } from "./wallet-query-keys";

export const useWalletQuery = (walletId: string, enabled = true) =>
  useQuery({
    queryKey: walletQueryKeys.detail(walletId),
    queryFn: () => getWallet(walletId),
    enabled: enabled && walletId.length > 0,
    retry: false,
  });
