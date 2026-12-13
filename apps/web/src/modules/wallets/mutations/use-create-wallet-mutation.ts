import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  createWallet,
  type CreateWalletInput,
} from "../api/wallets-api";
import { walletQueryKeys } from "../queries/wallet-query-keys";

export const useCreateWalletMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateWalletInput) => createWallet(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: walletQueryKeys.all }),
  });
};
