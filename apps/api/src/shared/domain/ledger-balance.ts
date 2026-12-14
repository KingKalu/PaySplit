export type LedgerBalanceEntry = {
  direction: "DEBIT" | "CREDIT";
  amount: bigint;
};

export type LedgerNormalBalanceSide = "DEBIT" | "CREDIT";

export const calculateLedgerBalance = (
  entries: LedgerBalanceEntry[],
  normalBalanceSide: LedgerNormalBalanceSide,
): bigint =>
  entries.reduce(
    (balance, entry) =>
      entry.direction === normalBalanceSide
        ? balance + entry.amount
        : balance - entry.amount,
    0n,
  );
