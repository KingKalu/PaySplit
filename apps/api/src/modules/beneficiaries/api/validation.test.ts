import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createBeneficiarySchema,
  resolveBankAccountSchema,
  updateBeneficiarySchema,
} from "./validation.js";

test("validates and normalizes Beneficiary creation input", () => {
  assert.deepEqual(
    createBeneficiarySchema.parse({
      name: "  Mom  ",
      category: "FAMILY",
      bankName: "  Access Bank  ",
      accountNumber: " 0123456789 ",
      accountName: " Jane Doe ",
      paymentNarration: "   ",
    }),
    {
      name: "Mom",
      category: "FAMILY",
      bankName: "Access Bank",
      accountNumber: "0123456789",
      accountName: "Jane Doe",
      paymentNarration: null,
    },
  );
});

test("allows clearing optional Beneficiary fields and rejects empty updates", () => {
  assert.deepEqual(
    updateBeneficiarySchema.parse({
      bankCode: "",
      paymentNarration: null,
    }),
    { bankCode: null, paymentNarration: null },
  );
  assert.equal(updateBeneficiarySchema.safeParse({}).success, false);
  assert.equal(
    updateBeneficiarySchema.safeParse({ userId: "another-user" }).success,
    false,
  );
});

test("rejects malformed Beneficiary creation details", () => {
  for (const input of [
    {
      name: "Jane",
      category: "UNKNOWN",
      bankName: "Access Bank",
      accountNumber: "0123456789",
      accountName: "Jane Doe",
    },
    {
      name: "Jane",
      category: "FAMILY",
      bankName: "Access Bank",
      accountNumber: "12345",
      accountName: "Jane Doe",
    },
    {
      name: "Jane",
      category: "FAMILY",
      bankName: "Access Bank",
      accountNumber: "0123456789",
      accountName: "Jane Doe",
      unexpected: true,
    },
  ]) {
    assert.equal(createBeneficiarySchema.safeParse(input).success, false);
  }
});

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
