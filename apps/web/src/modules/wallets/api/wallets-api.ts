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
};

export type CreateWalletInput = {
  name: string;
  category: WalletCategory;
  targetAmount?: string | null;
  description?: string | null;
};

export const getWallets = async (): Promise<Wallet[]> => {
  const { data } = await apiClient.get<{ wallets: Wallet[] }>("/wallets");
  return data.wallets;
};

export const createWallet = async (
  input: CreateWalletInput,
): Promise<Wallet> => {
  const { data } = await apiClient.post<{ wallet: Wallet }>("/wallets", input);
  return data.wallet;
};
