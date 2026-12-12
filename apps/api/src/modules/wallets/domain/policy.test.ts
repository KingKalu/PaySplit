import assert from "node:assert/strict";
import { test } from "node:test";
import {
  getWalletDeletionResult,
  isValidWalletTargetAmount,
} from "./policy.js";

test("accepts only positive Wallet target amounts with two-decimal precision", () => {
  assert.equal(isValidWalletTargetAmount("1"), true);
  assert.equal(isValidWalletTargetAmount("0.01"), true);
  assert.equal(isValidWalletTargetAmount("0"), false);
  assert.equal(isValidWalletTargetAmount("1.001"), false);
  assert.equal(isValidWalletTargetAmount("100000000000000000"), false);
});

test("blocks deletion for non-zero balances and pending transactions", () => {
  assert.equal(getWalletDeletionResult(1n, false), "NON_ZERO_BALANCE");
  assert.equal(getWalletDeletionResult(0n, true), "PENDING_TRANSACTIONS");
  assert.equal(getWalletDeletionResult(0n, false), "DELETED");
});
