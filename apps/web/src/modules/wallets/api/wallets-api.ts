import { apiClient } from "../../../lib/api/client";

export type WalletCategory =
  | "SAVINGS"
  | "EMERGENCY"
  | "RENT"
  | "BILLS"
  | "EDUCATION"
  | "TRAVEL"
  | "INVESTMENT"
  | "OTHER";

export type Wallet = {
  id: string;
  name: string;
  category: WalletCategory;
  targetAmount: string | null;
  description: string | null;
  currency: string;
  balance: string;
  createdAt: string;
};

export type CreateWalletInput = {
  name: string;
  category: WalletCategory;
  targetAmount?: string | null;
  description?: string | null;
};

export type UpdateWalletInput = Partial<CreateWalletInput>;

export type WalletActivitySummary = {
  totalAllocated: string;
  totalMovedBack: string;
};

export type WalletDetails = {
  wallet: Wallet;
  activitySummary: WalletActivitySummary;
};

export const getWallets = async (): Promise<Wallet[]> => {
  const { data } = await apiClient.get<{ wallets: Wallet[] }>("/wallets");
  return data.wallets;
};

export const getWallet = async (walletId: string): Promise<WalletDetails> => {
  const { data } = await apiClient.get<WalletDetails>(`/wallets/${walletId}`);
  return data;
};

export const createWallet = async (
  input: CreateWalletInput,
): Promise<Wallet> => {
  const { data } = await apiClient.post<{ wallet: Wallet }>("/wallets", input);
  return data.wallet;
};

export const updateWallet = async (
  walletId: string,
  input: UpdateWalletInput,
): Promise<Wallet> => {
  const { data } = await apiClient.patch<{ wallet: Wallet }>(
    `/wallets/${walletId}`,
    input,
  );
  return data.wallet;
};
