export const walletQueryKeys = {
  all: ["wallets"] as const,
  list: ["wallets", "list"] as const,
  detail: (walletId: string) => ["wallets", "detail", walletId] as const,
};
