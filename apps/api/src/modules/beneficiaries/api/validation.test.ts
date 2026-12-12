import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveBankAccountSchema } from "./validation.js";

test("validates and normalizes bank account lookup input", () => {
  assert.deepEqual(
    resolveBankAccountSchema.parse({
      bankCode: " 044 ",
      accountNumber: " 0123456789 ",
    }),
    {
      bankCode: "044",
      accountNumber: "0123456789",
    },
  );
});

test("rejects malformed or unexpected bank account lookup input", () => {
  for (const input of [
    { bankCode: "", accountNumber: "0123456789" },
    { bankCode: "044", accountNumber: "12345" },
    { bankCode: "044", accountNumber: "abcdefghij" },
    {
      bankCode: "044",
      accountNumber: "0123456789",
      extra: "unexpected",
    },
  ]) {
    assert.equal(resolveBankAccountSchema.safeParse(input).success, false);
  }
});
