import assert from "node:assert/strict";
import { test } from "node:test";
import { calculateLedgerBalance } from "./ledger-balance.js";

test("calculates a Wallet balance from posted credits and debits", () => {
  assert.equal(
    calculateLedgerBalance([
      { direction: "CREDIT", amount: 125000n },
      { direction: "CREDIT", amount: 5000n },
      { direction: "DEBIT", amount: 20000n },
    ]),
    110000n,
  );
});

test("returns zero when ledger entries fully offset", () => {
  assert.equal(
    calculateLedgerBalance([
      { direction: "CREDIT", amount: 5000n },
      { direction: "DEBIT", amount: 5000n },
    ]),
    0n,
  );
});
