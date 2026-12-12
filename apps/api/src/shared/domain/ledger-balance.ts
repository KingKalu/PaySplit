export type LedgerBalanceEntry = {
  direction: "DEBIT" | "CREDIT";
  amount: bigint;
};

export const calculateLedgerBalance = (entries: LedgerBalanceEntry[]): bigint =>
  entries.reduce(
    (balance, entry) =>
      entry.direction === "CREDIT"
        ? balance + entry.amount
        : balance - entry.amount,
    0n,
  );
