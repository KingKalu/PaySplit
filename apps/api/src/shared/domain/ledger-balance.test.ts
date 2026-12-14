import assert from "node:assert/strict";
import { test } from "node:test";
import { calculateLedgerBalance } from "./ledger-balance.js";

test("calculates a Wallet balance from posted credits and debits", () => {
  assert.equal(
    calculateLedgerBalance(
      [
        { direction: "CREDIT", amount: 125000n },
        { direction: "CREDIT", amount: 5000n },
        { direction: "DEBIT", amount: 20000n },
      ],
      "CREDIT",
    ),
    110000n,
  );
});

test("returns zero when ledger entries fully offset", () => {
  assert.equal(
    calculateLedgerBalance(
      [
        { direction: "CREDIT", amount: 5000n },
        { direction: "DEBIT", amount: 5000n },
      ],
      "CREDIT",
    ),
    0n,
  );
});

test("calculates debit-normal account balances", () => {
  assert.equal(
    calculateLedgerBalance(
      [
        { direction: "DEBIT", amount: 1500n },
        { direction: "CREDIT", amount: 200n },
      ],
      "DEBIT",
    ),
    1300n,
  );
});
