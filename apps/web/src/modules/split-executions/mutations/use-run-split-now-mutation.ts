import { useMutation, useQueryClient } from "@tanstack/react-query";
import { runSplitNow } from "../api/split-executions-api";
import { splitExecutionQueryKeys } from "../queries/split-execution-query-keys";
import { transactionQueryKeys } from "../../transactions/queries/transaction-query-keys";
import { walletQueryKeys } from "../../wallets/queries/wallet-query-keys";

export const useRunSplitNowMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (idempotencyKey: string) => runSplitNow(idempotencyKey),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: splitExecutionQueryKeys.all,
      });
      queryClient.invalidateQueries({
        queryKey: transactionQueryKeys.history,
      });
      queryClient.invalidateQueries({
        queryKey: walletQueryKeys.all,
      });
    },
  });
};
