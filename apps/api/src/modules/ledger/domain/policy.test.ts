import assert from "node:assert/strict";
import { test } from "node:test";
import type {
  CreateLedgerEntry,
  LedgerTransactionDraft,
} from "./interfaces.js";
import {
  validateLedgerCurrency,
  validateLedgerEntries,
  validateLedgerAccountOwnership,
  validatePendingLedgerTransactionCanPost,
  validateLedgerTransaction,
  validateLedgerWalletIsActive,
} from "./policy.js";

const entries: CreateLedgerEntry[] = [
  { accountId: "salary-account", direction: "DEBIT", amount: 125000n },
  { accountId: "wallet-account", direction: "CREDIT", amount: 125000n },
];

const transaction: LedgerTransactionDraft = {
  userId: "user-1",
  reference: "salary-1-wallet-1",
  type: "WALLET_ALLOCATION",
  status: "POSTED",
  currency: "NGN",
  entries,
};

test("allows balanced positive entries with distinct accounts", () => {
  assert.doesNotThrow(() => validateLedgerEntries(entries));
  assert.doesNotThrow(() => validateLedgerTransaction(transaction));
});

test("rejects unbalanced entries, non-positive amounts and repeated accounts", () => {
  assert.throws(
    () => validateLedgerEntries([entries[0], { ...entries[1], amount: 1n }]),
    /must balance/,
  );
  assert.throws(
    () =>
      validateLedgerEntries([
        { ...entries[0], amount: 0n },
        { ...entries[1], amount: 0n },
      ]),
    /must balance/,
  );
  assert.throws(
    () =>
      validateLedgerEntries([
        entries[0],
        { ...entries[1], accountId: entries[0].accountId },
      ]),
    /only once/,
  );
});

test("allows empty entries only for failed transactions", () => {
  assert.throws(
    () => validateLedgerTransaction({ ...transaction, entries: [] }),
    /requires balanced entries/,
  );
  assert.doesNotThrow(() =>
    validateLedgerTransaction({
      ...transaction,
      status: "FAILED",
      entries: [],
    }),
  );
});

test("enforces currency and active-wallet ledger policies", () => {
  assert.throws(
    () => validateLedgerCurrency("NGN", ["NGN", "USD"]),
    /same currency/,
  );
  assert.doesNotThrow(() => validateLedgerCurrency("NGN", ["NGN", "NGN"]));
  assert.throws(
    () =>
      validateLedgerWalletIsActive({
        deletedAt: new Date("2026-01-01T00:00:00.000Z"),
      }),
    /deleted Wallet/,
  );
  assert.doesNotThrow(() => validateLedgerWalletIsActive(null));
});

test("prevents a transaction from posting to another user's accounts", () => {
  assert.throws(
    () =>
      validateLedgerAccountOwnership("user-1", [
        {
          userId: "user-2",
          type: "WALLET",
          wallet: { userId: "user-2", deletedAt: null },
          salaryAccount: null,
        },
      ]),
    /another user/,
  );
  assert.doesNotThrow(() =>
    validateLedgerAccountOwnership("user-1", [
      {
        userId: null,
        type: "PROVIDER_CLEARING",
        wallet: null,
        salaryAccount: null,
      },
    ]),
  );
  assert.throws(
    () =>
      validateLedgerAccountOwnership("user-1", [
        {
          userId: null,
          type: "PROVIDER_CLEARING",
          wallet: { userId: "user-1", deletedAt: null },
          salaryAccount: null,
        },
      ]),
    /System ledger accounts/,
  );
});

test("allows posting only pending ledger transactions", () => {
  assert.doesNotThrow(() => validatePendingLedgerTransactionCanPost("PENDING"));
  assert.throws(
    () => validatePendingLedgerTransactionCanPost("POSTED"),
    /Only pending/,
  );
});
