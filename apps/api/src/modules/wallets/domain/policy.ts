import type { WalletDeletionResult } from "./interfaces.js";

const targetAmountPattern = /^(?:0|[1-9]\d{0,16})(?:\.\d{1,2})?$/;

export const isValidWalletTargetAmount = (value: string): boolean => {
  if (!targetAmountPattern.test(value)) {
    return false;
  }

  const [wholeUnits, fractionalUnits = ""] = value.split(".");
  return (
    BigInt(wholeUnits) * 100n + BigInt(fractionalUnits.padEnd(2, "0")) > 0n
  );
};

export const getWalletDeletionResult = (
  balance: bigint,
  hasPendingTransactions: boolean,
): WalletDeletionResult => {
  if (balance !== 0n) {
    return "NON_ZERO_BALANCE";
  }
  if (hasPendingTransactions) {
    return "PENDING_TRANSACTIONS";
  }

  return "DELETED";
};
