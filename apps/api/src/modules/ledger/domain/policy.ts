import type {
  CreateLedgerEntry,
  LedgerTransactionDraft,
  LedgerTransactionStatus,
} from "./interfaces.js";

type LedgerAccountOwnership = {
  userId: string | null;
  type:
    | "WALLET"
    | "SALARY_ACCOUNT"
    | "PROVIDER_CLEARING"
    | "PLATFORM_FEE"
    | "EQUITY";
  wallet: { userId: string; deletedAt: Date | null } | null;
  salaryAccount: { userId: string } | null;
};

export const validateLedgerEntries = (entries: CreateLedgerEntry[]): void => {
  if (entries.length < 2) {
    throw new Error("Ledger transaction debits and credits must balance");
  }

  let debits = 0n;
  let credits = 0n;
  for (const entry of entries) {
    if (entry.amount <= 0n) {
      throw new Error("Ledger transaction debits and credits must balance");
    }

    if (entry.direction === "DEBIT") {
      debits += entry.amount;
    } else {
      credits += entry.amount;
    }
  }
  if (debits !== credits) {
    throw new Error("Ledger transaction debits and credits must balance");
  }

  if (
    new Set(entries.map((entry) => entry.accountId)).size !== entries.length
  ) {
    throw new Error("A ledger account can appear only once per transaction");
  }
};

export const validateLedgerTransaction = (
  transaction: LedgerTransactionDraft,
): void => {
  if (!transaction.userId.trim()) {
    throw new Error("Ledger transaction owner is required");
  }
  if (!transaction.reference.trim() || transaction.reference.length > 200) {
    throw new Error(
      "Ledger transaction reference must contain 1-200 characters",
    );
  }
  if (!/^[A-Z]{3}$/.test(transaction.currency)) {
    throw new Error("Ledger transaction currency must be a three-letter code");
  }
  if (transaction.entries.length === 0) {
    if (transaction.status !== "FAILED") {
      throw new Error(
        "A financial ledger transaction requires balanced entries",
      );
    }
  } else {
    validateLedgerEntries(transaction.entries);
  }
  if (
    transaction.description !== undefined &&
    transaction.description !== null &&
    transaction.description.length > 500
  ) {
    throw new Error(
      "Ledger transaction description must not exceed 500 characters",
    );
  }
};

export const validatePendingLedgerTransactionCanPost = (
  status: LedgerTransactionStatus,
): void => {
  if (status !== "PENDING") {
    throw new Error("Only pending ledger transactions can be posted");
  }
};

export const validateLedgerCurrency = (
  transactionCurrency: string,
  accountCurrencies: string[],
): void => {
  if (accountCurrencies.some((currency) => currency !== transactionCurrency)) {
    throw new Error(
      "Ledger accounts and transaction must use the same currency",
    );
  }
};

export const validateLedgerWalletIsActive = (
  wallet: { deletedAt: Date | null } | null,
): void => {
  if (wallet && wallet.deletedAt !== null) {
    throw new Error("Cannot record ledger entries for a deleted Wallet");
  }
};

export const validateLedgerAccountOwnership = (
  transactionUserId: string,
  accounts: LedgerAccountOwnership[],
): void => {
  for (const account of accounts) {
    if (account.type === "WALLET") {
      if (
        account.userId !== transactionUserId ||
        account.wallet?.userId !== transactionUserId ||
        account.salaryAccount !== null
      ) {
        throw new Error("Ledger transaction references another user's Wallet");
      }
      continue;
    }

    if (account.type === "SALARY_ACCOUNT") {
      if (
        account.userId !== transactionUserId ||
        account.salaryAccount?.userId !== transactionUserId ||
        account.wallet !== null
      ) {
        throw new Error(
          "Ledger transaction references another user's salary account",
        );
      }
      continue;
    }

    if (account.userId !== null && account.userId !== transactionUserId) {
      throw new Error("Ledger transaction references another user's account");
    }
    if (account.wallet !== null || account.salaryAccount !== null) {
      throw new Error("System ledger accounts cannot point to user accounts");
    }
  }
};
