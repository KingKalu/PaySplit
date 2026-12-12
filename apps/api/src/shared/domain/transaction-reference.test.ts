import assert from "node:assert/strict";
import { test } from "node:test";
import { generateTransactionReference } from "./transaction-reference.js";

test("generates unique transaction references with the expected format", () => {
  const first = generateTransactionReference();
  const second = generateTransactionReference();

  assert.match(first, /^txn_[0-9a-f]{32}$/);
  assert.match(second, /^txn_[0-9a-f]{32}$/);
  assert.notEqual(first, second);
});
