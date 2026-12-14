import { useMutation, useQueryClient } from "@tanstack/react-query";
import { updateWallet, type UpdateWalletInput } from "../api/wallets-api";
import { walletQueryKeys } from "../queries/wallet-query-keys";

export const useUpdateWalletMutation = (walletId: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: UpdateWalletInput) => updateWallet(walletId, input),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: walletQueryKeys.all }),
        queryClient.invalidateQueries({
          queryKey: walletQueryKeys.detail(walletId),
        }),
      ]),
  });
};
